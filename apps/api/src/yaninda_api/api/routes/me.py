import uuid

from fastapi import APIRouter, status
from sqlalchemy import case, delete, null, or_, select
from sqlalchemy.dialects.postgresql import insert

from yaninda_api.api.deps import CurrentUser, DbSession
from yaninda_api.core.security import utcnow
from yaninda_api.models import Device
from yaninda_api.schemas.auth import UserOut
from yaninda_api.schemas.devices import DeviceOut, DeviceUpsert, UpdateMeRequest

router = APIRouter(prefix="/me", tags=["me"])


@router.patch("")
def update_me(body: UpdateMeRequest, user: CurrentUser, db: DbSession) -> UserOut:
    """Görünen ad ve kilit ekranı gizlilik tercihi."""
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    return UserOut.model_validate(user)


@router.put("/devices")
def upsert_device(body: DeviceUpsert, user: CurrentUser, db: DbSession) -> DeviceOut:
    """Cihaz kaydı (`installation_id` ile upsert). Uygulama her açılışta çağırır.

    Kurulum başka bir hesaba aitse (cihazda hesap değişti) bu kullanıcıya devredilir.
    Push token değişirse ya da cihaz el değiştirirse önceki devre dışı bırakma kaldırılır.
    """
    now = utcnow()
    values = body.model_dump() | {"user_id": user.id, "last_seen_at": now}
    stmt = insert(Device).values(id=uuid.uuid4(), created_at=now, **values)
    excluded = stmt.excluded
    stmt = stmt.on_conflict_do_update(
        index_elements=[Device.installation_id],
        set_={
            "user_id": excluded.user_id,
            "platform": excluded.platform,
            "expo_push_token": excluded.expo_push_token,
            "notifications_permission": excluded.notifications_permission,
            "app_version": excluded.app_version,
            "last_seen_at": excluded.last_seen_at,
            "disabled_at": case(
                (
                    or_(
                        Device.expo_push_token.is_distinct_from(excluded.expo_push_token),
                        Device.user_id != excluded.user_id,
                    ),
                    null(),
                ),
                else_=Device.disabled_at,
            ),
        },
    ).returning(Device.id)
    device_id = db.execute(stmt).scalar_one()
    db.commit()
    device = db.scalars(
        select(Device).where(Device.id == device_id).execution_options(populate_existing=True)
    ).one()
    return DeviceOut.model_validate(device)


@router.delete("/devices/{installation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_device(installation_id: str, user: CurrentUser, db: DbSession) -> None:
    """Çıkışta cihaz kaydını siler. Yalnızca kendi cihazı; bulunamasa da 204 (idempotent)."""
    db.execute(
        delete(Device).where(Device.installation_id == installation_id, Device.user_id == user.id)
    )
    db.commit()
