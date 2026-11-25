from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints, model_validator

from yaninda_api.models import InviteKind
from yaninda_api.schemas.auth import DisplayName

InviteCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


class CreateInviteRequest(BaseModel):
    # `device_login` kodları `/elders/{elder_id}/login-codes` ile üretilir.
    kind: InviteKind = InviteKind.NEW_ELDER
    elder_display_name: DisplayName | None = None

    @model_validator(mode="after")
    def _name_required_for_new_elder(self) -> "CreateInviteRequest":
        if self.kind == InviteKind.DEVICE_LOGIN:
            raise ValueError("Giriş kodu yakınınızın sayfasından oluşturulur.")
        if self.kind == InviteKind.NEW_ELDER and self.elder_display_name is None:
            raise ValueError("Yakınınızın adı gerekli.")
        if self.kind == InviteKind.LINK_EXISTING:
            self.elder_display_name = None  # Mevcut yaşlı bireyin adı kullanılır
        return self


class CreatedInvite(BaseModel):
    code: str  # Yalnızca oluşturulurken bir kez gösterilir (ör. "ABCD-EFGH")
    kind: InviteKind
    elder_display_name: str | None  # `link_existing` için null
    expires_at: datetime


class CreatedLoginCode(BaseModel):
    code: str
    expires_at: datetime


class InviteCodeRequest(BaseModel):
    code: InviteCode


class InvitePreview(BaseModel):
    """Yaşlı birey kabul etmeden önce kimin, hangi adla davet ettiğini görür."""

    kind: InviteKind
    inviter_display_name: str
    # new_elder: önerilen ad; device_login ve link_existing: yaşlı bireyin mevcut adı
    elder_display_name: str
    expires_at: datetime
