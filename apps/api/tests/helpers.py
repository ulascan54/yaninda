"""Testlerde ortak kullanılan küçük yardımcılar."""

from fastapi.testclient import TestClient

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
    """Mevcut yaşlı bireye bağlantı kodu ile ikinci bir aile bireyi bağlar."""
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
