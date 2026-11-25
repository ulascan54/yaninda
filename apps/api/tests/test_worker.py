from datetime import timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from tests.helpers import (
    API,
    auth,
    create_elder,
    elder_id,
    link_family,
    make_occurrence,
    make_rule,
    register_family,
)
from yaninda_api.core.security import utcnow
from yaninda_api.models import (
    NotificationKind,
    NotificationOutbox,
    OccurrenceStatus,
    OutboxStatus,
    ReminderOccurrence,
)
from yaninda_api.worker import run_once


def outbox_rows(db: Session) -> list[NotificationOutbox]:
    db.expire_all()
    return list(db.scalars(select(NotificationOutbox).order_by(NotificationOutbox.created_at)))


def test_worker_generates_occurrences_idempotently(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    make_rule(db, elder_id(elder))  # API dışı: henüz oluşum yok
    now = utcnow()

    first = run_once(db, now)
    second = run_once(db, now)
    assert first.generated == 2
    assert second.generated == 0
    assert db.scalar(select(func.count()).select_from(ReminderOccurrence)) == 2


def test_worker_marks_missed_once_and_notifies_each_family_member(
    client: TestClient, db: Session
) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    second = register_family(client, email="ikinci@example.com", name="Mehmet")
    link_family(client, second, elder)
    rule = make_rule(db, elder_id(elder), active=False)  # üretim bu testi etkilemesin
    occ = make_occurrence(db, rule, utcnow() - timedelta(minutes=45))
    not_yet = make_occurrence(
        db, rule, utcnow() - timedelta(minutes=10), local_date=occ.local_date + timedelta(days=1)
    )

    now = utcnow()
    assert run_once(db, now).missed == 1
    assert run_once(db, now + timedelta(seconds=30)).missed == 0

    db.expire_all()
    stored = db.get(ReminderOccurrence, occ.id)
    assert stored.status == OccurrenceStatus.MISSED
    assert stored.missed_at == now
    assert db.get(ReminderOccurrence, not_yet.id).status == OccurrenceStatus.SCHEDULED

    rows = outbox_rows(db)
    assert len(rows) == 2
    assert {str(r.recipient_user_id) for r in rows} == {
        family["user"]["id"],
        second["user"]["id"],
    }
    # Aile bireylerinin kayıtlı cihazı yok: gönderim adımı bunu açıkça işaretler
    assert all(
        r.kind == NotificationKind.MISSED and r.status == OutboxStatus.NO_DEVICES for r in rows
    )
    assert rows[0].title == "Fatma Teyze henüz onaylamadı"
    hhmm = occ.scheduled_at.astimezone(ZoneInfo("Europe/Istanbul")).strftime("%H:%M")
    assert rows[0].body == f"{hhmm} Tansiyon ilacı hatırlatması 30 dakikadır onay bekliyor."
    assert rows[0].body.endswith("Tansiyon ilacı hatırlatması 30 dakikadır onay bekliyor.")


def test_revoked_link_gets_no_notification(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]
    client.delete(f"{API}/care-links/{link_id}", headers=auth(family))
    rule = make_rule(db, elder_id(elder), active=False)
    make_occurrence(db, rule, utcnow() - timedelta(minutes=45))

    assert run_once(db).missed == 1
    assert outbox_rows(db) == []


def test_late_ack_enqueues_second_notification(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder), active=False)
    occ = make_occurrence(db, rule, utcnow() - timedelta(minutes=45))
    run_once(db)

    response = client.post(f"{API}/occurrences/{occ.id}/acknowledge", headers=auth(elder))
    assert response.json()["status"] == "acknowledged_late"
    # Tekrar onay: ikinci late_ack oluşmaz
    client.post(f"{API}/occurrences/{occ.id}/acknowledge", headers=auth(elder))

    rows = outbox_rows(db)
    assert [r.kind for r in rows] == [NotificationKind.MISSED, NotificationKind.LATE_ACK]
    assert rows[1].title == "Fatma Teyze Tansiyon ilacı hatırlatmasını geç onayladı"


def test_on_time_ack_wins_over_worker(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder), active=False)
    occ = make_occurrence(db, rule, utcnow() - timedelta(minutes=5))

    assert (
        client.post(f"{API}/occurrences/{occ.id}/acknowledge", headers=auth(elder)).json()["status"]
        == "acknowledged"
    )
    # Süre dolduktan sonra worker çalışsa da onaylı oluşum missed olmaz
    assert run_once(db, utcnow() + timedelta(hours=1)).missed == 0
    assert outbox_rows(db) == []
