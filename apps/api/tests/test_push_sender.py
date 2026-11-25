import json
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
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
from yaninda_api.models import (
    DeliveryStatus,
    Device,
    NotificationDelivery,
    NotificationOutbox,
    OutboxStatus,
)
from yaninda_api.services.push import (
    ExpoPushProvider,
    LogPushProvider,
    PushMessage,
    PushProviderError,
    PushReceipt,
    PushTicket,
)
from yaninda_api.services.push_sender import MAX_ATTEMPTS, RECEIPT_DELAY
from yaninda_api.worker import run_once


class FakeProvider:
    """Ağa çıkmayan test sağlayıcısı."""

    def __init__(self) -> None:
        self.sent: list[PushMessage] = []
        self.ticket_errors: dict[str, str] = {}  # token → hata kodu
        self.receipts: dict[str, PushReceipt] = {}
        self.fail_send = False
        self._counter = 0

    def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        if self.fail_send:
            raise PushProviderError("ağ hatası")
        self.sent.extend(messages)
        tickets = []
        for message in messages:
            if message.to in self.ticket_errors:
                tickets.append(PushTicket(status="error", error=self.ticket_errors[message.to]))
            else:
                self._counter += 1
                tickets.append(PushTicket(status="ok", id=f"ticket-{self._counter}"))
        return tickets

    def get_receipts(self, ticket_ids: list[str]) -> dict[str, PushReceipt]:
        return {tid: self.receipts[tid] for tid in ticket_ids if tid in self.receipts}


def register_device(client: TestClient, tokens: dict, installation: str, token: str) -> None:
    response = client.put(
        f"{API}/me/devices",
        json={
            "installation_id": installation,
            "platform": "android",
            "expo_push_token": token,
            "notifications_permission": "granted",
            "app_version": "1.0.0",
        },
        headers=auth(tokens),
    )
    assert response.status_code == 200, response.text


@pytest.fixture
def missed_setup(client: TestClient, db: Session) -> dict:
    family = register_family(client)
    elder = create_elder(client, family)
    rule = make_rule(db, elder_id(elder), active=False)
    occ = make_occurrence(db, rule, utcnow() - timedelta(minutes=45))
    return {"family": family, "elder": elder, "occurrence": occ}


def deliveries(db: Session) -> list[NotificationDelivery]:
    db.expire_all()
    return list(db.scalars(select(NotificationDelivery).order_by(NotificationDelivery.created_at)))


def test_sender_accepts_then_receipt_confirms(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    register_device(client, missed_setup["family"], "aile-tel", "ExponentPushToken[aile]")
    provider = FakeProvider()
    now = utcnow()

    result = run_once(db, now, provider)
    assert (result.missed, result.sent) == (1, 1)
    assert len(provider.sent) == 1
    message = provider.sent[0]
    assert message.to == "ExponentPushToken[aile]"
    assert message.title == "Fatma Teyze henüz onaylamadı"
    assert message.data["type"] == "missed"
    assert message.data["occurrence_id"] == str(missed_setup["occurrence"].id)

    [delivery] = deliveries(db)
    assert delivery.status == DeliveryStatus.ACCEPTED_BY_PROVIDER
    assert delivery.expo_ticket_id == "ticket-1"
    outbox = db.scalars(select(NotificationOutbox)).one()
    assert outbox.status == OutboxStatus.SENT and outbox.attempts == 1

    # Makbuz henüz zamanı gelmeden sorgulanmaz
    provider.receipts["ticket-1"] = PushReceipt(status="ok")
    assert run_once(db, now + timedelta(minutes=1), provider).receipts == 0
    assert run_once(db, now + RECEIPT_DELAY, provider).receipts == 1
    [delivery] = deliveries(db)
    assert delivery.status == DeliveryStatus.PROVIDER_CONFIRMED
    assert delivery.expo_receipt_id == "ticket-1"

    # Tekrar çalıştırmak ikinci gönderim üretmez
    run_once(db, now + timedelta(hours=1), provider)
    assert len(provider.sent) == 1


def test_missing_receipt_is_retried_later(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    register_device(client, missed_setup["family"], "aile-tel", "ExponentPushToken[aile]")
    provider = FakeProvider()
    now = utcnow()
    run_once(db, now, provider)

    assert run_once(db, now + RECEIPT_DELAY, provider).receipts == 0
    [delivery] = deliveries(db)
    assert delivery.status == DeliveryStatus.ACCEPTED_BY_PROVIDER
    assert delivery.receipt_check_after > now + RECEIPT_DELAY


def test_device_not_registered_ticket_disables_device(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    register_device(client, missed_setup["family"], "eski-tel", "ExponentPushToken[eski]")
    register_device(client, missed_setup["family"], "yeni-tel", "ExponentPushToken[yeni]")
    provider = FakeProvider()
    provider.ticket_errors["ExponentPushToken[eski]"] = "DeviceNotRegistered"

    run_once(db, utcnow(), provider)

    db.expire_all()
    old = db.scalars(select(Device).where(Device.installation_id == "eski-tel")).one()
    new = db.scalars(select(Device).where(Device.installation_id == "yeni-tel")).one()
    assert old.disabled_at is not None
    assert new.disabled_at is None
    statuses = sorted(d.status.value for d in deliveries(db))
    assert statuses == ["accepted_by_provider", "failed"]
    assert db.scalars(select(NotificationOutbox)).one().status == OutboxStatus.SENT


def test_device_not_registered_receipt_disables_device(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    register_device(client, missed_setup["family"], "aile-tel", "ExponentPushToken[aile]")
    provider = FakeProvider()
    now = utcnow()
    run_once(db, now, provider)
    provider.receipts["ticket-1"] = PushReceipt(status="error", error="DeviceNotRegistered")

    run_once(db, now + RECEIPT_DELAY, provider)
    [delivery] = deliveries(db)
    assert delivery.status == DeliveryStatus.FAILED
    assert delivery.error == "DeviceNotRegistered"
    assert db.scalars(select(Device)).one().disabled_at is not None


def test_provider_failure_retries_with_backoff_then_fails(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    register_device(client, missed_setup["family"], "aile-tel", "ExponentPushToken[aile]")
    provider = FakeProvider()
    provider.fail_send = True
    now = utcnow()

    run_once(db, now, provider)
    db.expire_all()
    outbox = db.scalars(select(NotificationOutbox)).one()
    assert outbox.status == OutboxStatus.PENDING
    assert outbox.attempts == 1
    assert outbox.next_attempt_at > now
    assert outbox.last_error == "ağ hatası"

    # Bekleme süresi dolmadan yeniden denenmez
    run_once(db, now + timedelta(seconds=1), provider)
    db.expire_all()
    assert db.scalars(select(NotificationOutbox)).one().attempts == 1

    later = now
    for _ in range(MAX_ATTEMPTS):
        later += timedelta(hours=1)
        run_once(db, later, provider)
    db.expire_all()
    outbox = db.scalars(select(NotificationOutbox)).one()
    assert outbox.status == OutboxStatus.FAILED
    assert outbox.attempts == MAX_ATTEMPTS
    assert [d.status for d in deliveries(db)] == [DeliveryStatus.FAILED]


def test_link_revoked_before_send_cancels(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    family = missed_setup["family"]
    register_device(client, family, "aile-tel", "ExponentPushToken[aile]")
    from yaninda_api.services.notifications import mark_missed

    mark_missed(db, utcnow())
    db.commit()
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]
    client.delete(f"{API}/care-links/{link_id}", headers=auth(family))

    provider = FakeProvider()
    run_once(db, utcnow(), provider)
    assert provider.sent == []
    db.expire_all()
    assert db.scalars(select(NotificationOutbox)).one().status == OutboxStatus.CANCELLED


def test_denied_permission_devices_are_skipped(
    client: TestClient, db: Session, missed_setup: dict
) -> None:
    client.put(
        f"{API}/me/devices",
        json={
            "installation_id": "izinsiz",
            "platform": "ios",
            "expo_push_token": "ExponentPushToken[x]",
            "notifications_permission": "denied",
        },
        headers=auth(missed_setup["family"]),
    )
    provider = FakeProvider()
    run_once(db, utcnow(), provider)
    assert provider.sent == []
    db.expire_all()
    assert db.scalars(select(NotificationOutbox)).one().status == OutboxStatus.NO_DEVICES


def test_log_provider_never_confirms() -> None:
    provider = LogPushProvider()
    [ticket] = provider.send([PushMessage(to="t", title="a", body="b")])
    assert ticket.status == "ok"
    assert provider.get_receipts([ticket.id or ""]) == {}


def test_expo_provider_parses_tickets_and_receipts() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        if request.url.path.endswith("/push/send"):
            return httpx.Response(
                200,
                json={
                    "data": [
                        {"status": "ok", "id": "abc"},
                        {
                            "status": "error",
                            "message": "not registered",
                            "details": {"error": "DeviceNotRegistered"},
                        },
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "data": {
                    "abc": {"status": "ok"},
                    "def": {"status": "error", "details": {"error": "MessageRateExceeded"}},
                }
            },
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    provider = ExpoPushProvider(access_token="gizli", client=client)
    tickets = provider.send(
        [PushMessage(to="t1", title="a", body="b"), PushMessage(to="t2", title="a", body="b")]
    )
    assert tickets[0] == PushTicket(status="ok", id="abc")
    assert tickets[1].status == "error" and tickets[1].error == "DeviceNotRegistered"
    assert requests[0].headers["Authorization"] == "Bearer gizli"
    sent_payload = json.loads(requests[0].content)
    assert sent_payload[0]["to"] == "t1" and sent_payload[0]["sound"] == "default"

    receipts = provider.get_receipts(["abc", "def"])
    assert receipts["abc"].status == "ok"
    assert receipts["def"].error == "MessageRateExceeded"
    assert json.loads(requests[1].content) == {"ids": ["abc", "def"]}


def test_expo_provider_raises_on_http_error() -> None:
    client = httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(503)))
    provider = ExpoPushProvider(client=client)
    with pytest.raises(PushProviderError):
        provider.send([PushMessage(to="t", title="a", body="b")])
