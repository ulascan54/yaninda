from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

from yaninda_api.schemas.auth import DisplayName

InviteCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


class CreateInviteRequest(BaseModel):
    elder_display_name: DisplayName


class CreatedInvite(BaseModel):
    code: str  # Yalnızca oluşturulurken bir kez gösterilir (ör. "ABCD-EFGH")
    elder_display_name: str
    expires_at: datetime


class InviteCodeRequest(BaseModel):
    code: InviteCode


class InvitePreview(BaseModel):
    """Yaşlı birey kabul etmeden önce kimin, hangi adla davet ettiğini görür."""

    inviter_display_name: str
    elder_display_name: str
    expires_at: datetime
