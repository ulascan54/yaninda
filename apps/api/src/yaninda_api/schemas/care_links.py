import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class UserRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    display_name: str


class CareLinkOut(BaseModel):
    id: uuid.UUID
    family_user: UserRef
    elder_user: UserRef
    consented_at: datetime
    created_at: datetime
