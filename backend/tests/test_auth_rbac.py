"""Phase 2 tests: health check, authentication, JWT revocation, RBAC, and audit logging."""

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import resolve_merchant_scope
from app.db.models import AuditLog, User
from app.services.audit_service import verify_audit_chain
from tests.conftest import login_and_get_headers


def test_health_check_and_security_headers(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["ai_provider_mode"] == "fallback"
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"
    assert "X-Request-ID" in resp.headers


def test_login_success_and_me_endpoint(client: TestClient) -> None:
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    me_resp = client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    me = me_resp.json()
    assert me["email"] == "analyst.mer1@smartfraud.ai"
    assert me["role"] == "analyst"
    assert me["merchant_id"] == "mer_nova_retail"


def test_login_invalid_credentials_denied_and_audited(
    client: TestClient, db_session: Session
) -> None:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst.mer1@smartfraud.ai", "password": "WrongPassword123"},
    )
    assert resp.status_code == 401
    audit = db_session.execute(
        select(AuditLog).where(AuditLog.action == "auth.login_failed")
    ).scalar_one_or_none()
    assert audit is not None
    assert audit.outcome == "denied"
    valid, count = verify_audit_chain(db_session)
    assert valid is True
    assert count >= 1


def test_logout_revokes_token_immediately(client: TestClient) -> None:
    headers = login_and_get_headers(client, "admin@smartfraud.ai")
    logout_resp = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200
    assert logout_resp.json()["status"] == "logged_out"

    me_after = client.get("/api/v1/auth/me", headers=headers)
    assert me_after.status_code == 401
    assert "revoked" in me_after.json()["error"]["message"].lower()


def test_unauthenticated_access_rejected(client: TestClient) -> None:
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401


def test_resolve_merchant_scope_enforces_tenant_boundary(db_session: Session) -> None:
    admin = db_session.execute(select(User).where(User.email == "admin@smartfraud.ai")).scalar_one()
    mer1_analyst = db_session.execute(
        select(User).where(User.email == "analyst.mer1@smartfraud.ai")
    ).scalar_one()

    assert resolve_merchant_scope(admin, None) is None
    assert resolve_merchant_scope(admin, "mer_orbit_digital") == "mer_orbit_digital"
    assert resolve_merchant_scope(mer1_analyst, None) == "mer_nova_retail"
    assert resolve_merchant_scope(mer1_analyst, "mer_nova_retail") == "mer_nova_retail"

    import pytest
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc_info:
        resolve_merchant_scope(mer1_analyst, "mer_orbit_digital")
    assert exc_info.value.status_code == 403
