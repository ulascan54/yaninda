import uuid
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from tests.helpers import API, auth, create_elder, elder_id, register_family
from yaninda_api.core.security import utcnow
from yaninda_api.models import OccurrenceStatus, ReminderOccurrence, ReminderRule
from yaninda_api.services.scheduling import generate_occurrences, local_to_utc, planned_times

RULE = {
    "kind": "medication",
    "title": "Tansiyon ilacı",
    "note": "Tok karnına",
    "local_time": "08:30",
    "weekdays": [1, 2, 3, 4, 5, 6, 7],
    "timezone": "Europe/Istanbul",
    "ack_window_minutes": 30,
}


def create_rule(client: TestClient, family: dict, elder: dict, **overrides: object) -> dict:
    response = client.post(
        f"{API}/elders/{elder_id(elder)}/reminder-rules",
        json={**RULE, **overrides},
        headers=auth(family),
    )
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
def pair(client: TestClient) -> tuple[dict, dict]:
    family = register_family(client)
    return family, create_elder(client, family)


def test_create_and_list_rule(client: TestClient, pair: tuple[dict, dict]) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder, weekdays=[5, 1, 3])

    assert rule["local_time"] == "08:30"
    assert rule["weekdays"] == [1, 3, 5]
    assert rule["active"] is True
    assert rule["elder_user_id"] == elder_id(elder)
    listed = client.get(f"{API}/elders/{elder_id(elder)}/reminder-rules", headers=auth(family))
    assert [r["id"] for r in listed.json()] == [rule["id"]]


@pytest.mark.parametrize(
    "overrides",
    [
        {"timezone": "Mars/Olympus"},
        {"timezone": "istanbul"},
        {"weekdays": []},
        {"weekdays": [1, 1]},
        {"weekdays": [0]},
        {"weekdays": [8]},
        {"ack_window_minutes": 4},
        {"ack_window_minutes": 241},
        {"local_time": "24:00"},
        {"local_time": "8:30"},
        {"local_time": "08:30:00"},
        {"title": ""},
        {"title": "x" * 81},
        {"note": "x" * 301},
        {"kind": "walk"},
    ],
)
def test_rule_validation(client: TestClient, pair: tuple[dict, dict], overrides: dict) -> None:
    family, elder = pair
    response = client.post(
        f"{API}/elders/{elder_id(elder)}/reminder-rules",
        json={**RULE, **overrides},
        headers=auth(family),
    )
    assert response.status_code == 422


def test_window_bounds_are_accepted(client: TestClient, pair: tuple[dict, dict]) -> None:
    family, elder = pair
    assert create_rule(client, family, elder, ack_window_minutes=5)["ack_window_minutes"] == 5
    assert create_rule(client, family, elder, ack_window_minutes=240)["ack_window_minutes"] == 240


def test_patch_rule_and_null_fields(client: TestClient, pair: tuple[dict, dict]) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder)

    response = client.patch(
        f"{API}/reminder-rules/{rule['id']}",
        json={"title": "Akşam ilacı", "note": None, "local_time": "20:15"},
        headers=auth(family),
    )
    assert response.status_code == 200
    body = response.json()
    assert (body["title"], body["note"], body["local_time"]) == ("Akşam ilacı", None, "20:15")
    assert body["weekdays"] == RULE["weekdays"]

    bad = client.patch(
        f"{API}/reminder-rules/{rule['id']}", json={"title": None}, headers=auth(family)
    )
    assert bad.status_code == 422


def test_delete_is_soft_and_cancels_future(
    client: TestClient, db: Session, pair: tuple[dict, dict]
) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder)
    assert (
        client.delete(f"{API}/reminder-rules/{rule['id']}", headers=auth(family)).status_code == 204
    )

    stored = db.get(ReminderRule, uuid.UUID(rule["id"]))
    assert stored is not None and stored.active is False
    statuses = set(db.scalars(select(ReminderOccurrence.status)).all())
    assert statuses <= {OccurrenceStatus.CANCELLED}
    listed = client.get(f"{API}/elders/{elder_id(elder)}/reminder-rules", headers=auth(family))
    assert listed.json() == []
    all_rules = client.get(
        f"{API}/elders/{elder_id(elder)}/reminder-rules?include_inactive=true", headers=auth(family)
    )
    assert len(all_rules.json()) == 1


def test_unlinked_family_gets_404_on_rule_endpoints(
    client: TestClient, pair: tuple[dict, dict]
) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder)
    stranger = register_family(client, email="yabanci@example.com", name="Yabancı")
    h = auth(stranger)

    assert (
        client.get(f"{API}/elders/{elder_id(elder)}/reminder-rules", headers=h).status_code == 404
    )
    assert (
        client.post(
            f"{API}/elders/{elder_id(elder)}/reminder-rules", json=RULE, headers=h
        ).status_code
        == 404
    )
    assert client.patch(f"{API}/reminder-rules/{rule['id']}", json={}, headers=h).status_code == 404
    assert client.delete(f"{API}/reminder-rules/{rule['id']}", headers=h).status_code == 404
    unknown = "00000000-0000-0000-0000-000000000000"
    assert client.get(f"{API}/elders/{unknown}/reminder-rules", headers=h).status_code == 404


def test_rule_create_generates_occurrences_idempotently(
    client: TestClient, db: Session, pair: tuple[dict, dict]
) -> None:
    family, elder = pair
    create_rule(client, family, elder)
    count = db.scalar(select(func.count()).select_from(ReminderOccurrence))
    assert count in (2, 3)  # 48 saatte her gün 08:30

    now = utcnow()
    generate_occurrences(db, now)
    generate_occurrences(db, now)
    db.commit()
    assert db.scalar(select(func.count()).select_from(ReminderOccurrence)) == count


def test_rule_update_reschedules_future_in_place(
    client: TestClient, db: Session, pair: tuple[dict, dict]
) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder)
    before = {o.local_date: o.id for o in db.scalars(select(ReminderOccurrence))}

    client.patch(
        f"{API}/reminder-rules/{rule['id']}", json={"title": "Yeni ad"}, headers=auth(family)
    )
    db.expire_all()
    after = db.scalars(select(ReminderOccurrence)).all()
    # Aynı günler, aynı kimlikler; başlık güncellendi
    assert {o.local_date: o.id for o in after} == before
    assert all(o.title == "Yeni ad" and o.status == OccurrenceStatus.SCHEDULED for o in after)


def test_rule_update_does_not_touch_past_or_acknowledged(
    client: TestClient, db: Session, pair: tuple[dict, dict]
) -> None:
    family, elder = pair
    rule = create_rule(client, family, elder)
    occurrences = db.scalars(
        select(ReminderOccurrence).order_by(ReminderOccurrence.local_date)
    ).all()
    first = occurrences[0]
    first.status = OccurrenceStatus.ACKNOWLEDGED
    first.acknowledged_at = utcnow()
    past = ReminderOccurrence(
        rule_id=first.rule_id,
        elder_user_id=first.elder_user_id,
        kind=first.kind,
        title="Eski",
        local_date=first.local_date - timedelta(days=5),
        scheduled_at=first.scheduled_at - timedelta(days=5),
        deadline_at=first.deadline_at - timedelta(days=5),
        status=OccurrenceStatus.MISSED,
        missed_at=utcnow() - timedelta(days=5),
    )
    db.add(past)
    db.commit()

    client.patch(
        f"{API}/reminder-rules/{rule['id']}", json={"local_time": "09:45"}, headers=auth(family)
    )
    db.expire_all()
    assert db.get(ReminderOccurrence, first.id).status == OccurrenceStatus.ACKNOWLEDGED
    refreshed_past = db.get(ReminderOccurrence, past.id)
    assert (refreshed_past.status, refreshed_past.title) == (OccurrenceStatus.MISSED, "Eski")


# --- Saat dilimi ve yaz saati ---


def _rule(local_time: time, tz: str, weekdays: list[int] | None = None) -> ReminderRule:
    return ReminderRule(
        local_time=local_time,
        timezone=tz,
        weekdays=weekdays or [1, 2, 3, 4, 5, 6, 7],
        ack_window_minutes=30,
        active=True,
    )


def test_istanbul_has_fixed_offset() -> None:
    tz = ZoneInfo("Europe/Istanbul")
    assert local_to_utc(date(2027, 1, 15), time(8, 30), tz) == datetime(
        2027, 1, 15, 5, 30, tzinfo=UTC
    )
    assert local_to_utc(date(2027, 7, 15), time(8, 30), tz) == datetime(
        2027, 7, 15, 5, 30, tzinfo=UTC
    )


def test_spring_forward_nonexistent_time_moves_to_next_valid_minute() -> None:
    tz = ZoneInfo("Europe/Berlin")
    # 2027-03-28 02:00 → 03:00 (CET → CEST); 02:30 yaşanmaz → 03:00 CEST = 01:00 UTC
    assert local_to_utc(date(2027, 3, 28), time(2, 30), tz) == datetime(
        2027, 3, 28, 1, 0, tzinfo=UTC
    )
    # Bir gün önce ve sonra normal
    assert local_to_utc(date(2027, 3, 27), time(2, 30), tz) == datetime(
        2027, 3, 27, 1, 30, tzinfo=UTC
    )
    assert local_to_utc(date(2027, 3, 29), time(2, 30), tz) == datetime(
        2027, 3, 29, 0, 30, tzinfo=UTC
    )


def test_fall_back_ambiguous_time_uses_first_occurrence() -> None:
    tz = ZoneInfo("Europe/Berlin")
    # 2027-10-31 03:00 CEST → 02:00 CET; 02:30 iki kez yaşanır → ilki (CEST, UTC+2)
    assert local_to_utc(date(2027, 10, 31), time(2, 30), tz) == datetime(
        2027, 10, 31, 0, 30, tzinfo=UTC
    )
    assert local_to_utc(date(2027, 11, 1), time(2, 30), tz) == datetime(
        2027, 11, 1, 1, 30, tzinfo=UTC
    )


def test_planned_times_respects_weekdays_and_window() -> None:
    rule = _rule(time(2, 30), "Europe/Berlin", weekdays=[7])  # yalnızca Pazar
    start = datetime(2027, 3, 26, 12, 0, tzinfo=UTC)  # Cuma
    planned = planned_times(rule, start, start + timedelta(hours=48))
    assert planned == [(date(2027, 3, 28), datetime(2027, 3, 28, 1, 0, tzinfo=UTC))]


def test_istanbul_rule_generates_each_day_once() -> None:
    rule = _rule(time(8, 30), "Europe/Istanbul")
    start = datetime(2027, 1, 15, 6, 0, tzinfo=UTC)  # 09:00 yerel, bugünkü 08:30 geçti
    planned = planned_times(rule, start, start + timedelta(hours=48))
    assert planned == [
        (date(2027, 1, 16), datetime(2027, 1, 16, 5, 30, tzinfo=UTC)),
        (date(2027, 1, 17), datetime(2027, 1, 17, 5, 30, tzinfo=UTC)),
    ]
