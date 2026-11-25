"""Testlerde ortak kullanılan küçük yardımcılar."""

import uuid
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from yaninda_api.models import OccurrenceStatus, ReminderKind, ReminderOccurrence, ReminderRule

API = "/api/v1"


def auth(tokens: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def register_family(
    client: TestClient, email: str = "aile@example.com", name: str = "Ayşe"
) -> dict:
    response = client.post(
        f"{API}/auth/register",
        json={"email": email, "password": "guclu-parola-1", "display_name": name},
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_elder(client: TestClient, family: dict, name: str = "Fatma Teyze") -> dict:
    """Aile bireyi davet kodu üretir, yaşlı birey kabul eder. Yaşlı bireyin tokenlarını döndürür."""
    invite = client.post(
        f"{API}/elder-invites", json={"elder_display_name": name}, headers=auth(family)
    )
    assert invite.status_code == 201, invite.text
    redeemed = client.post(f"{API}/elder-invites/redeem", json={"code": invite.json()["code"]})
    assert redeemed.status_code == 201, redeemed.text
    return redeemed.json()


def link_family(client: TestClient, family: dict, elder: dict) -> dict:
    """Mevcut yaşlı bireye bağlantı kodu ile bir aile bireyi bağlar."""
    invite = client.post(
        f"{API}/elder-invites", json={"kind": "link_existing"}, headers=auth(family)
    )
    assert invite.status_code == 201, invite.text
    accepted = client.post(
        f"{API}/elder-invites/accept-link",
        json={"code": invite.json()["code"]},
        headers=auth(elder),
    )
    assert accepted.status_code == 201, accepted.text
    return accepted.json()


def elder_id(elder: dict) -> str:
    return elder["user"]["id"]


def make_rule(db: Session, elder_user_id: str | uuid.UUID, **overrides: object) -> ReminderRule:
    """API'yi atlayarak (oluşum üretmeden) doğrudan kural ekler."""
    values: dict[str, object] = {
        "elder_user_id": uuid.UUID(str(elder_user_id)),
        "kind": ReminderKind.MEDICATION,
        "title": "Tansiyon ilacı",
        "local_time": time(8, 30),
        "weekdays": [1, 2, 3, 4, 5, 6, 7],
        "timezone": "Europe/Istanbul",
        "ack_window_minutes": 30,
        "active": True,
        **overrides,
    }
    rule = ReminderRule(**values)
    db.add(rule)
    db.commit()
    return rule


def make_occurrence(
    db: Session, rule: ReminderRule, scheduled_at: datetime, **overrides: object
) -> ReminderOccurrence:
    values: dict[str, object] = {
        "rule_id": rule.id,
        "elder_user_id": rule.elder_user_id,
        "kind": rule.kind,
        "title": rule.title,
        "note": rule.note,
        "local_date": scheduled_at.astimezone(ZoneInfo(rule.timezone)).date(),
        "scheduled_at": scheduled_at,
        "deadline_at": scheduled_at + timedelta(minutes=rule.ack_window_minutes),
        "status": OccurrenceStatus.SCHEDULED,
        **overrides,
    }
    occ = ReminderOccurrence(**values)
    db.add(occ)
    db.commit()
    return occ
