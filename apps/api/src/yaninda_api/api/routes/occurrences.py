import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query

from yaninda_api.api.deps import DbSession, ElderUser
from yaninda_api.core.security import utcnow
from yaninda_api.models import ReminderOccurrence
from yaninda_api.schemas.reminders import OccurrenceOut
from yaninda_api.services.occurrences import (
    acknowledge,
    local_day_bounds,
    occurrences_query,
    resolve_range,
)
from yaninda_api.services.scheduling import elder_timezone

router = APIRouter(tags=["occurrences"])

FromParam = Annotated[datetime | None, Query(alias="from")]
ToParam = Annotated[datetime | None, Query()]


@router.get("/me/occurrences")
def my_occurrences(
    user: ElderUser, db: DbSession, from_: FromParam = None, to: ToParam = None
) -> list[OccurrenceOut]:
    """Yaşlı bireyin oluşumları; varsayılan: yerel bugün 00:00 – yarın 24:00. İptal edilenler
    dönmez (cihaz yalnızca bunları yerel bildirim olarak planlar)."""
    default = local_day_bounds(elder_timezone(db, user.id), utcnow(), days=2)
    start, end = resolve_range(from_, to, default)
    rows = db.scalars(
        occurrences_query(user.id, start, end).order_by(ReminderOccurrence.scheduled_at)
    ).all()
    return [OccurrenceOut.of(occ) for occ in rows]


@router.post("/occurrences/{occurrence_id}/acknowledge")
def acknowledge_occurrence(
    occurrence_id: uuid.UUID, user: ElderUser, db: DbSession
) -> OccurrenceOut:
    """"Tamamladım" beyanı. Erken (planlanandan 60 dk önce) ya da iptal edilmişse 409."""
    occ, _late_after_missed = acknowledge(db, occurrence_id, user.id, utcnow())
    db.commit()
    return OccurrenceOut.of(occ)
