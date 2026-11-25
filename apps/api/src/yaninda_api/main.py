from fastapi import FastAPI

from yaninda_api.api.routes import (
    auth,
    care_links,
    elder_invites,
    health,
    me,
    occurrences,
    reminder_rules,
    tracking,
)
from yaninda_api.core.config import get_settings

API_PREFIX = "/api/v1"


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.app_name, version="0.1.0")
    app.include_router(health.router)
    app.include_router(auth.router, prefix=API_PREFIX)
    app.include_router(elder_invites.router, prefix=API_PREFIX)
    app.include_router(care_links.router, prefix=API_PREFIX)
    app.include_router(reminder_rules.router, prefix=API_PREFIX)
    app.include_router(occurrences.router, prefix=API_PREFIX)
    app.include_router(me.router, prefix=API_PREFIX)
    app.include_router(tracking.router, prefix=API_PREFIX)
    return app


app = create_app()
