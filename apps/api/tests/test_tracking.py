from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.helpers import (
    API,
    auth,
    create_elder,
    elder_id,
    make_occurrence,
    make_rule,
    register_family,
)
from tests.test_push_sender import FakeProvider, register_device
from yaninda_api.core.security import utcnow
from yaninda_api.models import OccurrenceStatus
from yaninda_api.worker import run_once

IST = ZoneInfo("Europe/Istanbul")


def _today_at(hour: int, minute: int = 0) -> datetime:
    today = utcnow().astimezone(IST).date()
    return datetime.combine(today, time(hour, minute), tzinfo=IST)


def test_today_summary_counts(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    now = utcnow()
    statuses = [
        OccurrenceStatus.ACKNOWLEDGED,
        OccurrenceStatus.ACKNOWLEDGED_LATE,
        OccurrenceStatus.MISSED,
        OccurrenceStatus.SCHEDULED,
        OccurrenceStatus.SCHEDULED,
        OccurrenceStatus.CANCELLED,
    ]
    for index, status in enumerate(statuses):
        rule = make_rule(db, elder_id(elder), title=f"Hatırlatma {index}", active=False)
        make_occurrence(db, rule, _today_at(0, index * 5), status=status)
    # Dün ve yarın sayılmaz
    other = make_rule(db, elder_id(elder), active=False)
    make_occurrence(db, other, _today_at(9) - timedelta(days=1), status=OccurrenceStatus.MISSED)
    make_occurrence(db, other, _today_at(9) + timedelta(days=1))

    response = client.get(f"{API}/elders/{elder_id(elder)}/today", headers=auth(family))
    assert response.status_code == 200
    body = response.json()
    assert body["timezone"] == "Europe/Istanbul"
    assert body["date"] == now.astimezone(IST).date().isoformat()
    assert body["summary"] == {
        "total": 5,
        "acknowledged": 1,
        "acknowledged_late": 1,
        "missed": 1,
        "pending": 2,
    }
    assert len(body["occurrences"]) == 5
    late = [o for o in body["occurrences"] if o["status"] == "acknowledged_late"]
    assert late[0]["is_late"] is True


def test_today_uses_elder_timezone(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    make_rule(db, elder_id(elder), timezone="America/New_York", active=True)
    body = client.get(f"{API}/elders/{elder_id(elder)}/today", headers=auth(family)).json()
    assert body["timezone"] == "America/New_York"
    assert body["date"] == utcnow().astimezone(ZoneInfo("America/New_York")).date().isoformat()


def test_history_range_order_and_filter(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder), active=False)
    now = utcnow()
    old = make_occurrence(db, rule, now - timedelta(days=2), status=OccurrenceStatus.MISSED)
    new = make_occurrence(db, rule, now - timedelta(days=1), status=OccurrenceStatus.ACKNOWLEDGED)
    make_occurrence(db, rule, now - timedelta(days=3), status=OccurrenceStatus.CANCELLED)
    base = f"{API}/elders/{elder_id(elder)}/occurrences"

    body = client.get(base, headers=auth(family)).json()
    assert [o["id"] for o in body] == [str(new.id), str(old.id)]  # yeni → eski, iptal yok

    missed = client.get(base, params={"status": "missed"}, headers=auth(family)).json()
    assert [o["id"] for o in missed] == [str(old.id)]
    cancelled = client.get(base, params={"status": "cancelled"}, headers=auth(family)).json()
    assert len(cancelled) == 1

    ranged = client.get(
        base,
        params={
            "from": (now - timedelta(days=1, hours=1)).isoformat(),
            "to": now.isoformat(),
        },
        headers=auth(family),
    ).json()
    assert [o["id"] for o in ranged] == [str(new.id)]


def test_history_range_limit(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    base = f"{API}/elders/{elder_id(elder)}/occurrences"
    now = utcnow()

    ok = client.get(
        base,
        params={"from": (now - timedelta(days=31)).isoformat(), "to": now.isoformat()},
        headers=auth(family),
    )
    assert ok.status_code == 200
    too_long = client.get(
        base,
        params={"from": (now - timedelta(days=32)).isoformat(), "to": now.isoformat()},
        headers=auth(family),
    )
    assert too_long.status_code == 422
    reversed_range = client.get(
        base,
        params={"from": now.isoformat(), "to": (now - timedelta(days=1)).isoformat()},
        headers=auth(family),
    )
    assert reversed_range.status_code == 422
    bad_status = client.get(base, params={"status": "done"}, headers=auth(family))
    assert bad_status.status_code == 422


def test_unlinked_family_gets_404_on_tracking(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    stranger = register_family(client, email="yabanci@example.com", name="Yabancı")
    h = auth(stranger)
    for path in ("today", "occurrences", "reminder-rules"):
        response = client.get(f"{API}/elders/{elder_id(elder)}/{path}", headers=h)
        assert response.status_code == 404, path
    assert client.post(f"{API}/elders/{elder_id(elder)}/login-codes", headers=h).status_code == 404
    # Yaşlı birey aile uç noktalarını kullanamaz
    assert (
        client.get(f"{API}/elders/{elder_id(elder)}/today", headers=auth(elder)).status_code == 403
    )


def test_family_notifications_feed(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    register_device(client, family, "aile-tel", "ExponentPushToken[aile]")
    rule = make_rule(db, elder_id(elder), active=False)
    occ = make_occurrence(db, rule, utcnow() - timedelta(minutes=45))
    run_once(db, utcnow(), FakeProvider())

    response = client.get(f"{API}/me/notifications", headers=auth(family))
    assert response.status_code == 200
    [item] = response.json()
    assert item["kind"] == "missed"
    assert item["status"] == "sent"
    assert item["elder_user"]["display_name"] == "Fatma Teyze"
    assert item["occurrence"]["id"] == str(occ.id)
    assert [d["status"] for d in item["deliveries"]] == ["accepted_by_provider"]
    assert item["deliveries"][0]["platform"] == "android"

    assert client.get(f"{API}/me/notifications", headers=auth(elder)).status_code == 403
    assert client.get(f"{API}/me/notifications?limit=0", headers=auth(family)).status_code == 422

    # Bağ sona erince geçmiş bildirimler de görünmez
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]
    client.delete(f"{API}/care-links/{link_id}", headers=auth(family))
    assert client.get(f"{API}/me/notifications", headers=auth(family)).json() == []
