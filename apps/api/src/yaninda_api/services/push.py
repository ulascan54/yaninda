"""Push sağlayıcısı soyutlaması.

Sağlayıcı yanıtları yalnızca "sağlayıcı kabul etti" (ticket) ve "sağlayıcı APNs/FCM'e iletti"
(receipt) anlamına gelir; cihazda gösterildiği hiçbir zaman varsayılmaz.
"""

import logging
import uuid
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

import httpx

from yaninda_api.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

DEVICE_NOT_REGISTERED = "DeviceNotRegistered"


class PushProviderError(Exception):
    """İsteğin tamamı başarısız (ağ hatası, 5xx, geçersiz yanıt). Yeniden denenebilir."""


@dataclass(frozen=True)
class PushMessage:
    to: str
    title: str
    body: str
    data: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PushTicket:
    status: Literal["ok", "error"]
    id: str | None = None
    error: str | None = None  # ör. "DeviceNotRegistered"
    message: str | None = None


@dataclass(frozen=True)
class PushReceipt:
    status: Literal["ok", "error"]
    error: str | None = None
    message: str | None = None


class PushProvider(Protocol):
    def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        """Mesaj başına (aynı sırada) bir ticket döndürür."""
        ...

    def get_receipts(self, ticket_ids: list[str]) -> dict[str, PushReceipt]:
        """Hazır olan makbuzlar; henüz hazır olmayanlar sözlükte yer almaz."""
        ...


class LogPushProvider:
    """Geliştirme sağlayıcısı: gönderilecek bildirimi log'a yazar.

    Ticket'lar `ok` döner (akış uçtan uca denenebilsin diye) ama makbuz hiçbir zaman
    dönmez; böylece kayıtlar asla `provider_confirmed` olmaz.
    """

    def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        tickets = []
        for message in messages:
            logger.info("[push:log] %s | %s | %s", message.to, message.title, message.body)
            tickets.append(PushTicket(status="ok", id=f"log-{uuid.uuid4()}"))
        return tickets

    def get_receipts(self, ticket_ids: list[str]) -> dict[str, PushReceipt]:
        return {}


class ExpoPushProvider:
    """Expo Push Service (https://docs.expo.dev/push-notifications/sending-notifications/)."""

    SEND_URL = "https://exp.host/--/api/v2/push/send"
    RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts"
    SEND_CHUNK = 100
    RECEIPTS_CHUNK = 1000

    def __init__(self, access_token: str | None = None, client: httpx.Client | None = None) -> None:
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        self._client = client or httpx.Client(timeout=15.0)
        self._headers = headers

    def _post(self, url: str, payload: object) -> Any:
        try:
            response = self._client.post(url, json=payload, headers=self._headers)
        except httpx.HTTPError as exc:
            raise PushProviderError(f"Expo isteği başarısız: {exc}") from exc
        if response.status_code >= 400:
            raise PushProviderError(f"Expo HTTP {response.status_code}: {response.text[:300]}")
        try:
            body = response.json()
        except ValueError as exc:
            raise PushProviderError("Expo yanıtı JSON değil") from exc
        if body.get("errors"):
            raise PushProviderError(f"Expo hatası: {body['errors']}")
        return body.get("data")

    @staticmethod
    def _error_code(item: dict[str, Any]) -> str | None:
        details = item.get("details") or {}
        return details.get("error") if isinstance(details, dict) else None

    def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        tickets: list[PushTicket] = []
        for start in range(0, len(messages), self.SEND_CHUNK):
            chunk = messages[start : start + self.SEND_CHUNK]
            payload = [
                {
                    "to": m.to,
                    "title": m.title,
                    "body": m.body,
                    "data": m.data,
                    "sound": "default",
                    "priority": "high",
                }
                for m in chunk
            ]
            data = self._post(self.SEND_URL, payload)
            if not isinstance(data, list) or len(data) != len(chunk):
                raise PushProviderError("Expo ticket yanıtı beklenen biçimde değil")
            for item in data:
                if item.get("status") == "ok":
                    tickets.append(PushTicket(status="ok", id=item.get("id")))
                else:
                    tickets.append(
                        PushTicket(
                            status="error",
                            error=self._error_code(item),
                            message=item.get("message"),
                        )
                    )
        return tickets

    def get_receipts(self, ticket_ids: list[str]) -> dict[str, PushReceipt]:
        receipts: dict[str, PushReceipt] = {}
        for start in range(0, len(ticket_ids), self.RECEIPTS_CHUNK):
            chunk = ticket_ids[start : start + self.RECEIPTS_CHUNK]
            data = self._post(self.RECEIPTS_URL, {"ids": chunk}) or {}
            if not isinstance(data, dict):
                raise PushProviderError("Expo makbuz yanıtı beklenen biçimde değil")
            for ticket_id, item in data.items():
                if item.get("status") == "ok":
                    receipts[ticket_id] = PushReceipt(status="ok")
                else:
                    receipts[ticket_id] = PushReceipt(
                        status="error",
                        error=self._error_code(item),
                        message=item.get("message"),
                    )
        return receipts


def get_push_provider(settings: Settings | None = None) -> PushProvider:
    settings = settings or get_settings()
    if settings.push_provider == "expo":
        token = (
            settings.expo_access_token.get_secret_value() if settings.expo_access_token else None
        )
        return ExpoPushProvider(access_token=token or None)
    return LogPushProvider()
