from datetime import timedelta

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
from yaninda_api.core.security import utcnow
from yaninda_api.models import OccurrenceStatus, ReminderOccurrence


def ack(client: TestClient, elder: dict, occ: ReminderOccurrence):  # noqa: ANN201
    return client.post(f"{API}/occurrences/{occ.id}/acknowledge", headers=auth(elder))


def test_elder_lists_own_occurrences(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder))
    now = utcnow()
    soon = make_occurrence(db, rule, now + timedelta(hours=1))
    make_occurrence(
        db,
        rule,
        now + timedelta(hours=2),
        local_date=soon.local_date + timedelta(days=1),
        status=OccurrenceStatus.CANCELLED,
    )

    response = client.get(
        f"{API}/me/occurrences",
        params={
            "from": (now - timedelta(hours=1)).isoformat(),
            "to": (now + timedelta(hours=5)).isoformat(),
        },
        headers=auth(elder),
    )
    assert response.status_code == 200
    body = response.json()
    assert [o["id"] for o in body] == [str(soon.id)]  # iptal edilen dönmez
    assert body[0]["title"] == "Tansiyon ilacı"
    assert body[0]["is_late"] is False

    # Aile bireyi bu uç noktayı kullanamaz
    assert client.get(f"{API}/me/occurrences", headers=auth(family)).status_code == 403


def test_ack_in_window(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    occ = make_occurrence(db, make_rule(db, elder_id(elder)), utcnow() - timedelta(minutes=5))

    response = ack(client, elder, occ)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "acknowledged"
    assert body["acknowledged_at"] is not None
    assert body["is_late"] is False

    # İdempotent: aynı yanıt
    again = ack(client, elder, occ)
    assert again.status_code == 200
    assert again.json() == body


def test_ack_too_early_is_rejected(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder))
    early = make_occurrence(db, rule, utcnow() + timedelta(minutes=90))

    response = ack(client, elder, early)
    assert response.status_code == 409
    assert "erken" in response.json()["detail"]

    # 60 dakika içinde ise kabul edilir
    soon = make_occurrence(
        db, rule, utcnow() + timedelta(minutes=50), local_date=early.local_date + timedelta(days=1)
    )
    assert ack(client, elder, soon).json()["status"] == "acknowledged"


def test_ack_cancelled_is_rejected(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    occ = make_occurrence(
        db, make_rule(db, elder_id(elder)), utcnow(), status=OccurrenceStatus.CANCELLED
    )
    assert ack(client, elder, occ).status_code == 409


def test_ack_after_missed_is_late_and_keeps_missed_at(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    missed_at = utcnow() - timedelta(minutes=10)
    occ = make_occurrence(
        db,
        make_rule(db, elder_id(elder)),
        utcnow() - timedelta(minutes=60),
        status=OccurrenceStatus.MISSED,
        missed_at=missed_at,
    )

    body = ack(client, elder, occ).json()
    assert body["status"] == "acknowledged_late"
    assert body["is_late"] is True
    assert body["missed_at"] is not None
    db.expire_all()
    stored = db.get(ReminderOccurrence, occ.id)
    assert stored is not None and stored.missed_at == missed_at


def test_ack_after_deadline_before_worker_is_late(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    occ = make_occurrence(db, make_rule(db, elder_id(elder)), utcnow() - timedelta(minutes=45))

    body = ack(client, elder, occ).json()
    assert body["status"] == "acknowledged_late"
    assert body["missed_at"] is None


def test_one_days_ack_does_not_complete_next_day(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder))
    today = make_occurrence(db, rule, utcnow() - timedelta(minutes=5))
    tomorrow = make_occurrence(
        db,
        rule,
        today.scheduled_at + timedelta(days=1),
        local_date=today.local_date + timedelta(days=1),
    )

    assert ack(client, elder, today).json()["status"] == "acknowledged"
    db.expire_all()
    assert db.get(ReminderOccurrence, tomorrow.id).status == OccurrenceStatus.SCHEDULED
    assert ack(client, elder, tomorrow).status_code == 409  # yarınki için henüz erken


def test_only_owner_can_ack(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    other_elder = create_elder(client, family, name="Ahmet Amca")
    occ = make_occurrence(db, make_rule(db, elder_id(elder)), utcnow())

    assert ack(client, other_elder, occ).status_code == 404
    assert ack(client, family, occ).status_code == 403
