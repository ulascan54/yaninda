import os
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from yaninda_api.db.session import get_db
from yaninda_api.main import create_app

TEST_DATABASE_URL = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://yaninda:yaninda_dev@localhost:5432/yaninda_test",
)


def _client_with_db(url: str) -> TestClient:
    engine = create_engine(url, connect_args={"connect_timeout": 2})
    factory = sessionmaker(bind=engine)

    def override_get_db() -> Iterator[Session]:
        with factory() as session:
            yield session

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def _database_available(url: str) -> bool:
    try:
        with create_engine(url, connect_args={"connect_timeout": 2}).connect():
            return True
    except OperationalError:
        return False


def test_health_returns_ok() -> None:
    client = TestClient(create_app())
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.skipif(
    not _database_available(TEST_DATABASE_URL),
    reason="Test veritabanına ulaşılamıyor (TEST_DATABASE_URL)",
)
def test_health_db_ok_when_database_reachable() -> None:
    response = _client_with_db(TEST_DATABASE_URL).get("/health/db")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_db_returns_503_when_database_unreachable() -> None:
    # 1 numaralı porta bağlantı hemen reddedilir; ağ gerektirmez.
    bad_url = "postgresql+psycopg://nobody:nopass@127.0.0.1:1/none"
    response = _client_with_db(bad_url).get("/health/db")
    assert response.status_code == 503
    assert response.json() == {"detail": {"status": "error", "database": "unreachable"}}
    assert "nopass" not in response.text
