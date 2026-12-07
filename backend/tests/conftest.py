"""Pytest fixtures providing isolated test database, FastAPI TestClient, and auth helpers."""

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

# Ensure test environment variables before importing app
os.environ["APP_ENV"] = "test"
os.environ["JWT_SECRET_KEY"] = "test-only-secret-key-at-least-32-chars-long-0001"
os.environ["DEMO_SEED_ON_STARTUP"] = "false"
os.environ["AI_PROVIDER"] = "fallback"
os.environ["GEMINI_API_KEY"] = ""

from app.core.rate_limit import rate_limiter  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.seed import seed_reference_data  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import create_app  # noqa: E402

TEST_DB_PATH = Path(__file__).resolve().parent / "test_smartfraud.db"


@pytest.fixture(scope="function")
def db_session() -> Generator[Session, None, None]:
    """Provide a clean SQLite test database session per test."""
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()

    test_engine = create_engine(
        f"sqlite:///{TEST_DB_PATH.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=test_engine)
    TestingSessionLocal = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)

    session = TestingSessionLocal()
    seed_reference_data(session)
    try:
        yield session
    finally:
        session.close()
        test_engine.dispose()
        if TEST_DB_PATH.exists():
            TEST_DB_PATH.unlink()


@pytest.fixture(scope="function")
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide FastAPI TestClient wired to the isolated test database."""
    rate_limiter.reset()
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc


def login_and_get_headers(client: TestClient, email: str, password: str = "SmartFraud!Demo2026") -> dict[str, str]:
    """Authenticate and return Authorization header dict."""
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
