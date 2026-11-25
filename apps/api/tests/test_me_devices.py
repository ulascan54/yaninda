from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from tests.helpers import API, auth, create_elder, register_family
from yaninda_api.core.security import utcnow
from yaninda_api.models import Device

DEVICE = {
    "installation_id": "kurulum-1",
    "platform": "ios",
    "expo_push_token": "ExponentPushToken[abc]",
    "notifications_permission": "granted",
    "app_version": "1.0.0",
}


def test_user_has_lock_screen_details_false_by_default(client: TestClient) -> None:
    family = register_family(client)
    assert family["user"]["lock_screen_details"] is False
    assert client.get(f"{API}/me", headers=auth(family)).json()["lock_screen_details"] is False


def test_patch_me(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)

    response = client.patch(f"{API}/me", json={"lock_screen_details": True}, headers=auth(elder))
    assert response.status_code == 200
    assert response.json()["lock_screen_details"] is True
    assert response.json()["display_name"] == "Fatma Teyze"

    response = client.patch(f"{API}/me", json={"display_name": "  Fatma  "}, headers=auth(family))
    assert response.json()["display_name"] == "Fatma"
    assert client.get(f"{API}/me", headers=auth(family)).json()["display_name"] == "Fatma"

    assert (
        client.patch(f"{API}/me", json={"display_name": ""}, headers=auth(family)).status_code
        == 422
    )
    assert (
        client.patch(f"{API}/me", json={"display_name": None}, headers=auth(family)).status_code
        == 422
    )
    assert client.patch(f"{API}/me", json={}).status_code == 401


def test_device_upsert_by_installation_id(client: TestClient, db: Session) -> None:
    family = register_family(client)

    first = client.put(f"{API}/me/devices", json=DEVICE, headers=auth(family))
    assert first.status_code == 200
    body = first.json()
    assert body["installation_id"] == "kurulum-1"
    assert body["notifications_permission"] == "granted"
    assert body["disabled_at"] is None

    second = client.put(
        f"{API}/me/devices",
        json={**DEVICE, "notifications_permission": "denied", "app_version": "1.1.0"},
        headers=auth(family),
    )
    assert second.json()["id"] == body["id"]
    assert second.json()["notifications_permission"] == "denied"
    assert second.json()["app_version"] == "1.1.0"
    assert len(db.scalars(select(Device)).all()) == 1

    bad = client.put(f"{API}/me/devices", json={**DEVICE, "platform": "web"}, headers=auth(family))
    assert bad.status_code == 422


def test_device_moves_to_new_account(client: TestClient, db: Session) -> None:
    family = register_family(client)
    other = register_family(client, email="diger@example.com", name="Diğer")
    client.put(f"{API}/me/devices", json=DEVICE, headers=auth(family))

    moved = client.put(f"{API}/me/devices", json=DEVICE, headers=auth(other))
    assert moved.status_code == 200
    device = db.scalars(select(Device)).one()
    assert str(device.user_id) == other["user"]["id"]


def test_new_token_reenables_disabled_device(client: TestClient, db: Session) -> None:
    family = register_family(client)
    client.put(f"{API}/me/devices", json=DEVICE, headers=auth(family))
    device = db.scalars(select(Device)).one()
    device.disabled_at = utcnow()
    db.commit()

    same = client.put(f"{API}/me/devices", json=DEVICE, headers=auth(family)).json()
    assert same["disabled_at"] is not None
    renewed = client.put(
        f"{API}/me/devices",
        json={**DEVICE, "expo_push_token": "ExponentPushToken[yeni]"},
        headers=auth(family),
    ).json()
    assert renewed["disabled_at"] is None


def test_delete_device_own_only(client: TestClient, db: Session) -> None:
    family = register_family(client)
    other = register_family(client, email="diger@example.com", name="Diğer")
    client.put(f"{API}/me/devices", json=DEVICE, headers=auth(family))

    assert client.delete(f"{API}/me/devices/kurulum-1", headers=auth(other)).status_code == 204
    assert len(db.scalars(select(Device)).all()) == 1
    assert client.delete(f"{API}/me/devices/kurulum-1", headers=auth(family)).status_code == 204
    assert db.scalars(select(Device)).all() == []


def test_family_sees_elder_notification_status(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)

    links = client.get(f"{API}/care-links", headers=auth(family)).json()
    assert links[0]["elder_status"] is None

    client.put(
        f"{API}/me/devices",
        json={**DEVICE, "notifications_permission": "denied"},
        headers=auth(elder),
    )
    status = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["elder_status"]
    assert status["notifications_permission"] == "denied"
    assert status["last_seen_at"] is not None

    # Yaşlı bireyin kendi görünümünde bu alan yok (null)
    assert client.get(f"{API}/care-links", headers=auth(elder)).json()[0]["elder_status"] is None
