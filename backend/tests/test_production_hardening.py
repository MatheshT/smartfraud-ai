"""Principal engineering checks: readiness, production fail-fast, eviction, SQL parity."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.requests import Request

from app.core.config import Settings
from app.core.rate_limit import SlidingWindowRateLimiter, client_ip_from_request
from app.db.models import Alert, RevokedToken
from app.services.audit_service import verify_audit_chain
from app.services.auth_service import prune_expired_revoked_tokens
from tests.conftest import login_and_get_headers


def _make_request(*, client_host: str = "127.0.0.1", headers: list[tuple[bytes, bytes]] | None = None) -> Request:
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/v1/health",
        "headers": headers or [],
        "client": (client_host, 50500),
        "scheme": "http",
        "server": ("testserver", 80),
    }
    return Request(scope)


def test_readiness_endpoint_healthy_and_observability_headers(client: TestClient) -> None:
    resp = client.get("/api/v1/ready", headers={"X-Request-ID": "req-ready-001"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ready"
    assert body["checks"]["database"]["status"] == "ok"
    assert body["checks"]["ml_model"]["status"] == "ok"
    assert body["checks"]["ml_model"]["version"] == "v1.0.0"
    assert body["checks"]["redis"]["status"] == "not_configured"
    assert resp.headers.get("X-Request-ID") == "req-ready-001"
    proc_ms = float(resp.headers["X-Process-Time-Ms"])
    assert proc_ms >= 0.0


def test_readiness_endpoint_degraded_returns_503_without_leaking_paths(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def _broken_runtime(_version: str | None = None):
        raise FileNotFoundError("C:/secret/internal/model_bundle.joblib")

    monkeypatch.setattr("app.api.v1.health.get_ml_runtime", _broken_runtime)
    resp = client.get("/api/v1/ready")
    assert resp.status_code == 503
    body = resp.json()
    assert body["status"] == "degraded"
    assert body["checks"]["ml_model"] == {
        "status": "error",
        "error_type": "FileNotFoundError",
    }
    assert "internal" not in str(body)


def test_production_config_rejects_default_jwt_secret_and_debug(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    monkeypatch.delenv("DEBUG", raising=False)
    with pytest.raises(ValidationError):
        Settings(app_env="production", _env_file=None)

    with pytest.raises(ValidationError):
        Settings(
            app_env="production",
            jwt_secret_key="prod-secret-key-with-more-than-thirty-two-chars",
            debug=True,
            _env_file=None,
        )

    valid = Settings(
        app_env="production",
        jwt_secret_key="prod-secret-key-with-more-than-thirty-two-chars",
        debug=False,
        _env_file=None,
    )
    assert valid.app_env == "production"


def test_rate_limiter_enforces_bounded_bucket_eviction() -> None:
    limiter = SlidingWindowRateLimiter(max_buckets=16)
    for idx in range(48):
        limiter.check(key=f"client:{idx}", limit=5, window_seconds=60)
    assert limiter.bucket_count() <= 16


def test_client_ip_respects_trusted_proxy_headers_flag(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    req = _make_request(
        client_host="10.0.0.5",
        headers=[(b"x-forwarded-for", b"203.0.113.42, 10.0.0.5")],
    )
    monkeypatch.setattr(
        "app.core.rate_limit.get_settings",
        lambda: Settings(trusted_proxy_headers=False, _env_file=None),
    )
    assert client_ip_from_request(req) == "10.0.0.5"

    monkeypatch.setattr(
        "app.core.rate_limit.get_settings",
        lambda: Settings(trusted_proxy_headers=True, _env_file=None),
    )
    assert client_ip_from_request(req) == "203.0.113.42"


def test_merchants_patch_and_sql_analytics_and_streaming_audit(
    client: TestClient,
    db_session: Session,
) -> None:
    admin_headers = login_and_get_headers(client, "admin@smartfraud.ai")
    replay = client.post(
        "/api/v1/demo/replay",
        json={"merchant_id": "mer_nova_retail"},
        headers=admin_headers,
    )
    assert replay.status_code == 200
    assert replay.json()["generated_count"] == 6

    merchants_resp = client.get("/api/v1/merchants", headers=admin_headers)
    assert merchants_resp.status_code == 200
    nova = next(m for m in merchants_resp.json() if m["id"] == "mer_nova_retail")
    assert nova["transaction_count"] == 6

    patch_resp = client.patch(
        "/api/v1/merchants/mer_nova_retail",
        json={"risk_tier": "high"},
        headers=admin_headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["risk_tier"] == "high"
    assert patch_resp.json()["transaction_count"] == nova["transaction_count"]
    assert patch_resp.json()["flagged_count"] == nova["flagged_count"]

    alert_pair = db_session.execute(
        select(Alert.id, Alert.transaction_id).where(Alert.merchant_id == "mer_nova_retail")
    ).first()
    assert alert_pair is not None
    alert_id, tx_id = alert_pair
    case_resp = client.post(
        "/api/v1/cases",
        json={
            "transaction_id": tx_id,
            "alert_id": alert_id,
            "title": "Investigate replay anomaly",
            "priority": "high",
        },
        headers=admin_headers,
    )
    assert case_resp.status_code == 201
    case_id = case_resp.json()["id"]
    client.patch(
        f"/api/v1/cases/{case_id}",
        json={"status": "resolved_false_positive", "resolution_summary": "Verified safe test."},
        headers=admin_headers,
    )

    overview = client.get(
        "/api/v1/analytics/overview",
        params={"merchant_id": "mer_nova_retail"},
        headers=admin_headers,
    )
    assert overview.status_code == 200
    ov = overview.json()
    assert ov["total_transactions"] == 6
    assert ov["synthetic_transactions"] == 6
    assert ov["case_review_outcomes"]["total_cases"] == 1
    assert ov["case_review_outcomes"]["resolved_false_positive"] == 1
    assert ov["case_review_outcomes"]["false_positive_rate_in_reviewed"] == 1.0
    assert len(ov["time_trends"]) >= 1
    assert ov["flagged_volume_at_risk"] > 0
    assert ov["scoring_latency_p50_ms"] > 0
    assert ov["scoring_latency_p95_ms"] >= ov["scoring_latency_p50_ms"]
    assert len(ov["payment_method_breakdown"]) >= 1
    assert len(ov["top_triggered_rules"]) >= 1

    valid, total_entries = verify_audit_chain(db_session)
    assert valid is True
    assert total_entries >= 4


def test_expired_revoked_tokens_are_pruned(db_session: Session) -> None:
    now = datetime.now(UTC)
    db_session.add(
        RevokedToken(
            jti="expired-jti-001",
            expires_at=now - timedelta(hours=2),
            revoked_at=now - timedelta(hours=3),
        )
    )
    db_session.add(
        RevokedToken(
            jti="active-jti-001",
            expires_at=now + timedelta(hours=1),
            revoked_at=now,
        )
    )
    db_session.commit()

    pruned = prune_expired_revoked_tokens(db_session, commit=True)
    assert pruned == 1
    remaining = db_session.execute(select(RevokedToken.jti)).scalars().all()
    assert remaining == ["active-jti-001"]


def test_case_forensics_assignees_and_search_enforces_tenant_isolation(
    client: TestClient,
    db_session: Session,
) -> None:
    nova_headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    orbit_headers = login_and_get_headers(client, "analyst.mer2@smartfraud.ai")

    assignees_resp = client.get("/api/v1/cases/assignees", headers=nova_headers)
    assert assignees_resp.status_code == 200
    emails = {u["email"] for u in assignees_resp.json()}
    assert "analyst.mer1@smartfraud.ai" in emails
    assert "analyst.mer2@smartfraud.ai" not in emails

    replay = client.post("/api/v1/demo/replay", json={}, headers=nova_headers)
    assert replay.status_code == 200

    alert_pair = db_session.execute(
        select(Alert.id, Alert.transaction_id).where(Alert.merchant_id == "mer_nova_retail")
    ).first()
    assert alert_pair is not None
    alert_id, tx_id = alert_pair

    nova_user = next(
        u for u in assignees_resp.json() if u["email"] == "analyst.mer1@smartfraud.ai"
    )
    created = client.post(
        "/api/v1/cases",
        json={
            "transaction_id": tx_id,
            "alert_id": alert_id,
            "title": "Forensic ring investigation check",
            "priority": "critical",
            "assigned_to_user_id": nova_user["id"],
        },
        headers=nova_headers,
    )
    assert created.status_code == 201
    case_body = created.json()
    assert case_body["assigned_to_email"] == "analyst.mer1@smartfraud.ai"
    assert case_body["assigned_to_name"] == nova_user["full_name"]

    search_resp = client.get(
        "/api/v1/cases",
        params={"search": "Forensic ring"},
        headers=nova_headers,
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] == 1

    forensics_resp = client.get(
        f"/api/v1/cases/{case_body['id']}/forensics",
        headers=nova_headers,
    )
    assert forensics_resp.status_code == 200
    f_body = forensics_resp.json()
    assert f_body["case_id"] == case_body["id"]
    assert f_body["device_tx_count"] >= 1
    assert f_body["merchant_open_cases"] >= 1

    cross_tenant = client.get(
        f"/api/v1/cases/{case_body['id']}/forensics",
        headers=orbit_headers,
    )
    assert cross_tenant.status_code == 403
