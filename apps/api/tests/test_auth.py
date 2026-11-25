from datetime import timedelta

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from yaninda_api.core.config import get_settings
from yaninda_api.core.security import JWT_ALGORITHM, utcnow
from yaninda_api.models import RefreshSession, User

API = "/api/v1"
FAMILY = {"email": "Ayse@Example.com", "password": "guclu-parola-1", "display_name": "Ayşe"}


def register(client: TestClient, **overrides: str) -> dict:
    response = client.post(f"{API}/auth/register", json={**FAMILY, **overrides})
    assert response.status_code == 201, response.text
    return response.json()


def auth_header(tokens: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_register_creates_family_user_and_returns_tokens(client: TestClient, db: Session) -> None:
    body = register(client)

    assert body["user"]["role"] == "family"
    assert body["user"]["email"] == "ayse@example.com"  # küçük harfe normalize edilir
    assert body["token_type"] == "bearer"
    user = db.scalars(select(User)).one()
    assert user.password_hash and user.password_hash != FAMILY["password"]


def test_register_rejects_duplicate_email_case_insensitively(client: TestClient) -> None:
    register(client)
    response = client.post(f"{API}/auth/register", json={**FAMILY, "email": "AYSE@example.com"})
    assert response.status_code == 409


def test_register_validates_input(client: TestClient) -> None:
    short = client.post(f"{API}/auth/register", json={**FAMILY, "password": "kisa"})
    blank = client.post(f"{API}/auth/register", json={**FAMILY, "display_name": "   "})
    bad_email = client.post(f"{API}/auth/register", json={**FAMILY, "email": "değil"})
    assert {short.status_code, blank.status_code, bad_email.status_code} == {422}


def test_login_with_correct_password(client: TestClient) -> None:
    register(client)
    response = client.post(
        f"{API}/auth/login", json={"email": "ayse@EXAMPLE.com", "password": FAMILY["password"]}
    )
    assert response.status_code == 200
    assert response.json()["user"]["display_name"] == "Ayşe"


def test_login_failures_share_one_message(client: TestClient) -> None:
    register(client)
    wrong_password = client.post(
        f"{API}/auth/login", json={"email": FAMILY["email"], "password": "yanlis-parola"}
    )
    unknown_email = client.post(
        f"{API}/auth/login", json={"email": "yok@example.com", "password": "yanlis-parola"}
    )
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_me_requires_valid_access_token(client: TestClient) -> None:
    tokens = register(client)
    assert client.get(f"{API}/me").status_code == 401
    assert client.get(f"{API}/me", headers={"Authorization": "Bearer bozuk"}).status_code == 401

    response = client.get(f"{API}/me", headers=auth_header(tokens))
    assert response.status_code == 200
    assert response.json()["email"] == "ayse@example.com"


def test_me_rejects_expired_access_token(client: TestClient) -> None:
    tokens = register(client)
    user_id = tokens["user"]["id"]
    expired = jwt.encode(
        {
            "sub": user_id,
            "role": "family",
            "type": "access",
            "exp": utcnow() - timedelta(seconds=1),
        },
        get_settings().jwt_secret.get_secret_value(),
        algorithm=JWT_ALGORITHM,
    )
    response = client.get(f"{API}/me", headers={"Authorization": f"Bearer {expired}"})
    assert response.status_code == 401


def test_refresh_rotates_token(client: TestClient) -> None:
    tokens = register(client)
    response = client.post(f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 200
    new_tokens = response.json()
    assert new_tokens["refresh_token"] != tokens["refresh_token"]
    assert client.get(f"{API}/me", headers=auth_header(new_tokens)).status_code == 200


def test_reusing_a_rotated_refresh_token_revokes_the_whole_session(client: TestClient) -> None:
    first = register(client)
    second = client.post(f"{API}/auth/refresh", json={"refresh_token": first["refresh_token"]})
    assert second.status_code == 200

    # Eski token tekrar kullanılıyor: çalınma belirtisi.
    reuse = client.post(f"{API}/auth/refresh", json={"refresh_token": first["refresh_token"]})
    assert reuse.status_code == 401

    # Meşru cihazın yeni token'ı da artık geçersiz.
    latest = client.post(
        f"{API}/auth/refresh", json={"refresh_token": second.json()["refresh_token"]}
    )
    assert latest.status_code == 401


def test_refresh_rejects_expired_token(client: TestClient, db: Session) -> None:
    tokens = register(client)
    session = db.scalars(select(RefreshSession)).one()
    session.expires_at = utcnow() - timedelta(seconds=1)
    db.commit()
    response = client.post(f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 401


def test_logout_revokes_refresh_token(client: TestClient) -> None:
    tokens = register(client)
    assert (
        client.post(
            f"{API}/auth/logout", json={"refresh_token": tokens["refresh_token"]}
        ).status_code
        == 204
    )
    response = client.post(f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 401
    # Bilinmeyen token ile çıkış da hata vermez (idempotent).
    assert client.post(f"{API}/auth/logout", json={"refresh_token": "yok"}).status_code == 204


def test_sessions_on_two_devices_are_independent(client: TestClient) -> None:
    phone = register(client)
    tablet = client.post(
        f"{API}/auth/login", json={"email": FAMILY["email"], "password": FAMILY["password"]}
    ).json()
    client.post(f"{API}/auth/logout", json={"refresh_token": phone["refresh_token"]})
    response = client.post(f"{API}/auth/refresh", json={"refresh_token": tablet["refresh_token"]})
    assert response.status_code == 200
