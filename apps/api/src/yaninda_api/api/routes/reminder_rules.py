import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from yaninda_api.api.deps import DbSession, FamilyUser, LinkedElder
from yaninda_api.core.security import utcnow
from yaninda_api.models import ReminderRule, User
from yaninda_api.schemas.reminders import ReminderRuleCreate, ReminderRuleOut, ReminderRuleUpdate
from yaninda_api.services.care_links import active_link
from yaninda_api.services.scheduling import cancel_future_occurrences, generate_for_rule

router = APIRouter(tags=["reminder-rules"])

_RULE_NOT_FOUND = HTTPException(
    status_code=status.HTTP_404_NOT_FOUND, detail="Hatırlatma bulunamadı."
)


def _linked_rule(db: Session, rule_id: uuid.UUID, user: User) -> ReminderRule:
    """Kural yoksa ya da aile bireyinin kuralın sahibiyle aktif bağı yoksa 404."""
    rule = db.scalars(
        select(ReminderRule).where(ReminderRule.id == rule_id).with_for_update()
    ).one_or_none()
    if (
        rule is None
        or active_link(db, family_user_id=user.id, elder_user_id=rule.elder_user_id) is None
    ):
        raise _RULE_NOT_FOUND
    return rule


@router.get("/elders/{elder_id}/reminder-rules")
def list_rules(
    elder: LinkedElder, db: DbSession, include_inactive: bool = False
) -> list[ReminderRuleOut]:
    """Varsayılan olarak yalnızca aktif kurallar; `include_inactive=true` silinenleri de verir."""
    query = select(ReminderRule).where(ReminderRule.elder_user_id == elder.id)
    if not include_inactive:
        query = query.where(ReminderRule.active.is_(True))
    rules = db.scalars(query.order_by(ReminderRule.local_time, ReminderRule.created_at)).all()
    return [ReminderRuleOut.of(rule) for rule in rules]


@router.post("/elders/{elder_id}/reminder-rules", status_code=status.HTTP_201_CREATED)
def create_rule(
    body: ReminderRuleCreate, elder: LinkedElder, user: FamilyUser, db: DbSession
) -> ReminderRuleOut:
    now = utcnow()
    rule = ReminderRule(
        elder_user_id=elder.id,
        created_by_user_id=user.id,
        **body.model_dump(),
        active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(rule)
    db.flush()
    # Cihaz yerel bildirim planlayabilsin diye oluşumlar hemen üretilir.
    generate_for_rule(db, rule, now)
    db.commit()
    return ReminderRuleOut.of(rule)


@router.patch("/reminder-rules/{rule_id}")
def update_rule(
    rule_id: uuid.UUID, body: ReminderRuleUpdate, user: FamilyUser, db: DbSession
) -> ReminderRuleOut:
    """Kısmi güncelleme. Gelecekteki, henüz başlamamış oluşumlar yeniden hesaplanır."""
    rule = _linked_rule(db, rule_id, user)
    now = utcnow()
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    rule.updated_at = now
    db.flush()
    cancel_future_occurrences(db, rule.id, now)
    generate_for_rule(db, rule, now)
    db.commit()
    return ReminderRuleOut.of(rule)


@router.delete("/reminder-rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(rule_id: uuid.UUID, user: FamilyUser, db: DbSession) -> None:
    """Yumuşak silme: kural pasifleşir, gelecekteki oluşumlar iptal edilir, geçmiş korunur."""
    rule = _linked_rule(db, rule_id, user)
    now = utcnow()
    rule.active = False
    rule.updated_at = now
    cancel_future_occurrences(db, rule.id, now)
    db.commit()
