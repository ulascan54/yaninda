"""Arka plan zamanlayıcısı: `uv run python -m yaninda_api.worker`

Her ~30 saniyede bir:
1. Önümüzdeki 48 saatin oluşumlarını üretir (idempotent).
2. Süresi dolan oluşumları `missed` yapar ve aileye outbox satırları ekler.

Birden fazla worker aynı anda güvenle çalışabilir (`FOR UPDATE SKIP LOCKED`, benzersiz
kısıtlar ve koşullu UPDATE'ler). Testler `run_once` fonksiyonunu `now` vererek çağırır.
"""

import logging
import signal
import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from types import FrameType

from sqlalchemy.orm import Session

from yaninda_api.core.config import get_settings
from yaninda_api.core.security import utcnow
from yaninda_api.db.session import get_sessionmaker
from yaninda_api.services.notifications import mark_missed
from yaninda_api.services.scheduling import generate_occurrences

logger = logging.getLogger("yaninda_api.worker")


@dataclass
class RunResult:
    generated: int = 0
    missed: int = 0
    errors: list[str] = field(default_factory=list)


def _step(db: Session, name: str, result: RunResult, fn: Callable[[], int]) -> int:
    """Bir adımı kendi işleminde çalıştırır; hata diğer adımları durdurmaz."""
    try:
        value = fn()
        db.commit()
        return value
    except Exception as exc:
        db.rollback()
        logger.exception("Worker adımı başarısız: %s", name)
        result.errors.append(f"{name}: {exc}")
        return 0


def run_once(db: Session, now: datetime | None = None) -> RunResult:
    """Worker döngüsünün tek turu."""
    now = now or utcnow()
    result = RunResult()
    result.generated = _step(db, "generate", result, lambda: generate_occurrences(db, now))
    result.missed = _step(db, "mark_missed", result, lambda: mark_missed(db, now))
    return result


def main() -> None:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    settings = get_settings()
    stop = threading.Event()

    def _handle_signal(signum: int, _frame: FrameType | None) -> None:
        logger.info("Sinyal alındı (%s), worker duruyor…", signal.Signals(signum).name)
        stop.set()

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    logger.info("Worker başladı (aralık: %s sn)", settings.worker_interval_seconds)
    session_factory = get_sessionmaker()
    while not stop.is_set():
        try:
            with session_factory() as db:
                result = run_once(db)
            if result.generated or result.missed or result.errors:
                logger.info("Tur: %s", result)
        except Exception:  # Veritabanı geçici olarak erişilemez vb.
            logger.exception("Worker turu başarısız")
        stop.wait(settings.worker_interval_seconds)
    logger.info("Worker durdu")


if __name__ == "__main__":
    main()
