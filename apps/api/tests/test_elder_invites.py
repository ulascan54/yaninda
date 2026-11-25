from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from yaninda_api.core.security import utcnow
from yaninda_api.models import ElderInvite, RefreshSession, User, UserRole

API = "/api/v1"


def family_tokens(client: TestClient, email: str = "aile@example.com") -> dict:
    response = client.post(
        f"{API}/auth/register",
        json={"email": email, "password": "guclu-parola-1", "display_name": "Ayşe"},
    )
    assert response.status_code == 201
    return response.json()


def create_invite(client: TestClient, tokens: dict, name: str = "Fatma Teyze") -> dict:
    response = client.post(
        f"{API}/elder-invites",
        json={"elder_display_name": name},
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_family_member_creates_invite_with_readable_code(client: TestClient, db: Session) -> None:
    invite = create_invite(client, family_tokens(client))

    assert len(invite["code"]) == 9 and invite["code"][4] == "-"
    stored = db.scalars(select(ElderInvite)).one()
    # Kodun kendisi veritabanında tutulmaz.
    assert invite["code"].replace("-", "") not in stored.code_hash


def test_only_family_members_can_create_invites(client: TestClient) -> None:
    assert client.post(f"{API}/elder-invites", json={"elder_display_name": "X"}).status_code == 401

    invite = create_invite(client, family_tokens(client))
    elder = client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]}).json()
    response = client.post(
        f"{API}/elder-invites",
        json={"elder_display_name": "Başka"},
        headers={"Authorization": f"Bearer {elder['access_token']}"},
    )
    assert response.status_code == 403


def test_preview_shows_inviter_without_consuming_code(client: TestClient) -> None:
    invite = create_invite(client, family_tokens(client))

    for _ in range(2):
        response = client.post(f"{API}/elder-invites/preview", json={"code": invite["code"]})
        assert response.status_code == 200
        assert response.json()["inviter_display_name"] == "Ayşe"
        assert response.json()["elder_display_name"] == "Fatma Teyze"


def test_code_is_accepted_in_lowercase_and_without_dash(client: TestClient) -> None:
    invite = create_invite(client, family_tokens(client))
    typed = " " + invite["code"].replace("-", " ").lower() + " "
    response = client.post(f"{API}/elder-invites/preview", json={"code": typed})
    assert response.status_code == 200


def test_redeem_creates_elder_account_and_session(client: TestClient, db: Session) -> None:
    invite = create_invite(client, family_tokens(client))

    response = client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]})
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["role"] == "elder"
    assert body["user"]["display_name"] == "Fatma Teyze"
    assert body["user"]["email"] is None

    me = client.get(f"{API}/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200

    elder = db.scalars(select(User).where(User.role == UserRole.ELDER)).one()
    stored = db.scalars(select(ElderInvite)).one()
    assert stored.redeemed_at is not None
    assert stored.elder_user_id == elder.id


def test_code_cannot_be_used_twice(client: TestClient) -> None:
    invite = create_invite(client, family_tokens(client))
    first = client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]})
    second = client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]})
    preview = client.post(f"{API}/elder-invites/preview", json={"code": invite["code"]})
    assert first.status_code == 201
    assert second.status_code == preview.status_code == 404


def test_expired_code_is_rejected(client: TestClient, db: Session) -> None:
    invite = create_invite(client, family_tokens(client))
    stored = db.scalars(select(ElderInvite)).one()
    stored.expires_at = utcnow() - timedelta(seconds=1)
    db.commit()

    response = client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]})
    assert response.status_code == 404


def test_unknown_and_malformed_codes_get_the_same_answer(client: TestClient) -> None:
    unknown = client.post(f"{API}/elder-invites/redeem", json={"code": "ABCD-EFGH"})
    malformed = client.post(f"{API}/elder-invites/redeem", json={"code": "kısa"})
    assert unknown.status_code == malformed.status_code == 404
    assert unknown.json() == malformed.json()


def test_elder_session_uses_long_lived_refresh_token(client: TestClient, db: Session) -> None:
    invite = create_invite(client, family_tokens(client))
    client.post(f"{API}/elder-invites/redeem", json={"code": invite["code"]})
    elder = db.scalars(select(User).where(User.role == UserRole.ELDER)).one()
    session = db.scalars(select(RefreshSession).where(RefreshSession.user_id == elder.id)).one()
    assert session.expires_at - utcnow() > timedelta(days=150)
