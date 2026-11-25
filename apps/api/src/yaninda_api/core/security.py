import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from yaninda_api.core.config import get_settings

JWT_ALGORITHM = "HS256"

_password_hash = PasswordHash.recommended()  # Argon2id
# E-posta bulunamadığında da aynı süre harcansın diye (kullanıcı varlığı sızmasın).
_DUMMY_HASH = _password_hash.hash("yaninda-dummy-password")

# Davet kodu alfabesi: karıştırılabilecek karakterler (0/O, 1/I/L) yok.
INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
INVITE_CODE_LENGTH = 8


def utcnow() -> datetime:
    return datetime.now(UTC)


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if password_hash is None:
        _password_hash.verify(password, _DUMMY_HASH)
        return False
    return _password_hash.verify(password, password_hash)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_refresh_token() -> str:
    return secrets.token_urlsafe(32)


def new_invite_code() -> str:
    """8 karakterlik kod (31^8 ≈ 8.5×10^11 olasılık). Gösterimde `ABCD-EFGH` biçimindedir."""
    return "".join(secrets.choice(INVITE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))


def normalize_invite_code(raw: str) -> str:
    """Yazılan kodu karşılaştırılabilir biçime getirir: büyük harf, boşluk ve tire yok."""
    return "".join(ch for ch in raw.upper() if ch.isascii() and ch.isalnum())


def format_invite_code(code: str) -> str:
    return f"{code[:4]}-{code[4:]}"


@dataclass(frozen=True)
class AccessTokenClaims:
    user_id: uuid.UUID
    role: str


def create_access_token(user_id: uuid.UUID, role: str) -> tuple[str, int]:
    settings = get_settings()
    expires_in = settings.access_token_minutes * 60
    now = utcnow()
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
        "type": "access",
    }
    token = jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm=JWT_ALGORITHM)
    return token, expires_in


def decode_access_token(token: str) -> AccessTokenClaims:
    """Geçersiz veya süresi dolmuş token için `jwt.InvalidTokenError` fırlatır."""
    payload = jwt.decode(
        token,
        get_settings().jwt_secret.get_secret_value(),
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "exp", "role", "type"]},
    )
    if payload["type"] != "access":
        raise jwt.InvalidTokenError("not an access token")
    try:
        user_id = uuid.UUID(payload["sub"])
    except ValueError as exc:
        raise jwt.InvalidTokenError("invalid subject") from exc
    return AccessTokenClaims(user_id=user_id, role=payload["role"])
