from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from tests.helpers import API, auth, create_elder, elder_id, link_family, register_family
from yaninda_api.models import CareLink, CareLinkStatus, User, UserRole


def test_redeem_creates_active_care_link(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)

    link = db.scalars(select(CareLink)).one()
    assert link.status == CareLinkStatus.ACTIVE
    assert str(link.elder_user_id) == elder_id(elder)
    assert str(link.family_user_id) == family["user"]["id"]
    assert link.consented_at is not None

    family_view = client.get(f"{API}/care-links", headers=auth(family)).json()
    elder_view = client.get(f"{API}/care-links", headers=auth(elder)).json()
    assert [item["elder_user"]["display_name"] for item in family_view] == ["Fatma Teyze"]
    assert [item["family_user"]["display_name"] for item in elder_view] == ["Ayşe"]
    assert family_view[0]["id"] == elder_view[0]["id"]


def test_new_elder_invite_requires_name(client: TestClient) -> None:
    family = register_family(client)
    response = client.post(f"{API}/elder-invites", json={}, headers=auth(family))
    assert response.status_code == 422
    response = client.post(
        f"{API}/elder-invites", json={"kind": "device_login"}, headers=auth(family)
    )
    assert response.status_code == 422


def test_link_existing_flow(client: TestClient) -> None:
    first = register_family(client)
    elder = create_elder(client, first)
    second = register_family(client, email="ikinci@example.com", name="Mehmet")

    invite = client.post(
        f"{API}/elder-invites", json={"kind": "link_existing"}, headers=auth(second)
    )
    assert invite.status_code == 201
    assert invite.json()["kind"] == "link_existing"
    assert invite.json()["elder_display_name"] is None
    code = invite.json()["code"]

    # Oturumsuz ve aile bireyi önizlemesi: geçersiz kodla aynı yanıt
    anonymous = client.post(f"{API}/elder-invites/preview", json={"code": code})
    as_family = client.post(
        f"{API}/elder-invites/preview", json={"code": code}, headers=auth(first)
    )
    assert anonymous.status_code == as_family.status_code == 404

    # Bağlantı kodu yeni hesap açmak için kullanılamaz
    assert client.post(f"{API}/elder-invites/redeem", json={"code": code}).status_code == 404

    preview = client.post(f"{API}/elder-invites/preview", json={"code": code}, headers=auth(elder))
    assert preview.status_code == 200
    assert preview.json()["kind"] == "link_existing"
    assert preview.json()["inviter_display_name"] == "Mehmet"
    assert preview.json()["elder_display_name"] == "Fatma Teyze"

    # Aile bireyi kabul edemez (yalnızca yaşlı birey)
    forbidden = client.post(
        f"{API}/elder-invites/accept-link", json={"code": code}, headers=auth(first)
    )
    assert forbidden.status_code == 403

    accepted = client.post(
        f"{API}/elder-invites/accept-link", json={"code": code}, headers=auth(elder)
    )
    assert accepted.status_code == 201
    assert accepted.json()["family_user"]["display_name"] == "Mehmet"
    assert accepted.json()["elder_user"]["id"] == elder_id(elder)

    again = client.post(
        f"{API}/elder-invites/accept-link", json={"code": code}, headers=auth(elder)
    )
    assert again.status_code == 404  # tek kullanımlık

    names = [
        x["family_user"]["display_name"]
        for x in client.get(f"{API}/care-links", headers=auth(elder)).json()
    ]
    assert sorted(names) == ["Ayşe", "Mehmet"]


def test_link_existing_when_already_linked_returns_existing_link(
    client: TestClient, db: Session
) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    existing = client.get(f"{API}/care-links", headers=auth(family)).json()[0]

    link = link_family(client, family, elder)
    assert link["id"] == existing["id"]
    assert db.scalars(select(CareLink)).all().__len__() == 1


def test_device_login_flow(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)

    created = client.post(f"{API}/elders/{elder_id(elder)}/login-codes", headers=auth(family))
    assert created.status_code == 201
    code = created.json()["code"]
    assert set(created.json()) == {"code", "expires_at"}

    preview = client.post(f"{API}/elder-invites/preview", json={"code": code})
    assert preview.status_code == 200
    assert preview.json()["kind"] == "device_login"
    assert preview.json()["elder_display_name"] == "Fatma Teyze"

    # Bağlantı kabulü için kullanılamaz
    wrong = client.post(
        f"{API}/elder-invites/accept-link", json={"code": code}, headers=auth(elder)
    )
    assert wrong.status_code == 404

    redeemed = client.post(f"{API}/elder-invites/redeem", json={"code": code})
    assert redeemed.status_code == 201
    assert redeemed.json()["user"]["id"] == elder_id(elder)
    # Yeni hesap oluşmadı
    assert len(db.scalars(select(User).where(User.role == UserRole.ELDER)).all()) == 1
    assert client.post(f"{API}/elder-invites/redeem", json={"code": code}).status_code == 404


def test_device_login_code_requires_link(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    stranger = register_family(client, email="yabanci@example.com", name="Yabancı")

    response = client.post(f"{API}/elders/{elder_id(elder)}/login-codes", headers=auth(stranger))
    assert response.status_code == 404

    # Kod üretildikten sonra bağ koparılırsa kod geçersizleşir
    code = client.post(f"{API}/elders/{elder_id(elder)}/login-codes", headers=auth(family)).json()[
        "code"
    ]
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]
    assert client.delete(f"{API}/care-links/{link_id}", headers=auth(elder)).status_code == 204
    assert client.post(f"{API}/elder-invites/preview", json={"code": code}).status_code == 404
    assert client.post(f"{API}/elder-invites/redeem", json={"code": code}).status_code == 404


def test_family_revoke_cuts_access(client: TestClient, db: Session) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]

    assert client.delete(f"{API}/care-links/{link_id}", headers=auth(family)).status_code == 204
    assert client.get(f"{API}/care-links", headers=auth(family)).json() == []
    assert client.get(f"{API}/care-links", headers=auth(elder)).json() == []
    rules = client.get(f"{API}/elders/{elder_id(elder)}/reminder-rules", headers=auth(family))
    assert rules.status_code == 404
    # İkinci kez sonlandırma: bulunamadı
    assert client.delete(f"{API}/care-links/{link_id}", headers=auth(family)).status_code == 404

    link = db.scalars(select(CareLink)).one()
    assert link.status == CareLinkStatus.REVOKED
    assert str(link.revoked_by_user_id) == family["user"]["id"]


def test_elder_revoke_cuts_access(client: TestClient) -> None:
    family = register_family(client)
    elder = create_elder(client, family)
    link_id = client.get(f"{API}/care-links", headers=auth(elder)).json()[0]["id"]

    assert client.delete(f"{API}/care-links/{link_id}", headers=auth(elder)).status_code == 204
    assert (
        client.get(f"{API}/elders/{elder_id(elder)}/today", headers=auth(family)).status_code == 404
    )
    login_code = client.post(f"{API}/elders/{elder_id(elder)}/login-codes", headers=auth(family))
    assert login_code.status_code == 404


def test_outsider_cannot_revoke_link(client: TestClient) -> None:
    family = register_family(client)
    create_elder(client, family)
    stranger = register_family(client, email="yabanci@example.com", name="Yabancı")
    link_id = client.get(f"{API}/care-links", headers=auth(family)).json()[0]["id"]

    assert client.delete(f"{API}/care-links/{link_id}", headers=auth(stranger)).status_code == 404
    assert len(client.get(f"{API}/care-links", headers=auth(family)).json()) == 1
