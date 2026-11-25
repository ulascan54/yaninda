import uuid
from collections.abc import Callable
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from yaninda_api.core.security import decode_access_token
from yaninda_api.db.session import get_db
from yaninda_api.models import User, UserRole
from yaninda_api.services.care_links import ELDER_NOT_FOUND, linked_elder_or_none

DbSession = Annotated[Session, Depends(get_db)]

_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Oturum geçersiz veya süresi dolmuş.",
    headers={"WWW-Authenticate": "Bearer"},
)


def _user_from_credentials(
    db: Session, credentials: HTTPAuthorizationCredentials | None
) -> User | None:
    if credentials is None:
        return None
    try:
        claims = decode_access_token(credentials.credentials)
    except jwt.InvalidTokenError:
        return None
    return db.get(User, claims.user_id)


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    user = _user_from_credentials(db, credentials)
    if user is None:
        raise _UNAUTHORIZED
    return user


def get_optional_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User | None:
    """Oturum isteğe bağlı uç noktalar için: geçersiz token anonim istek sayılır."""
    return _user_from_credentials(db, credentials)


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]


def require_role(role: UserRole) -> Callable[[User], User]:
    """Yalnızca belirtilen roldeki kullanıcıların erişebileceği uç noktalar için."""

    def dependency(user: CurrentUser) -> User:
        if user.role != role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bu işlem için yetkiniz yok.",
            )
        return user

    return dependency


FamilyUser = Annotated[User, Depends(require_role(UserRole.FAMILY))]
ElderUser = Annotated[User, Depends(require_role(UserRole.ELDER))]


def get_linked_elder(elder_id: uuid.UUID, user: FamilyUser, db: DbSession) -> User:
    """Yol parametresindeki yaşlı birey; çağıran aile bireyiyle aktif bağı yoksa 404."""
    elder = linked_elder_or_none(db, family_user_id=user.id, elder_user_id=elder_id)
    if elder is None:
        raise ELDER_NOT_FOUND
    return elder


LinkedElder = Annotated[User, Depends(get_linked_elder)]
