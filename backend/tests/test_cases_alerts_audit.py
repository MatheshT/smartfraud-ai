"""Phase 5 tests: alerts, case lifecycle, analytics aggregation, model drift, and audit integrity."""

from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import AuditLog
from app.services.audit_service import verify_audit_chain
from tests.conftest import login_and_get_headers


def _sample_tx(ext_id: str, suspicious: bool = True) -> dict:
    if suspicious:
        return {
            "external_tx_id": ext_id,
            "merchant_id": "mer_nova_retail",
            "amount": 52000.0,
            "currency": "INR",
            "event_timestamp": datetime(2026, 12, 3, 2, 0, tzinfo=UTC).isoformat(),
            "payment_method_category": "upi",
            "merchant_category": "ecommerce_retail",
            "is_international": False,
            "device_id_hash": "dev_susp_99",
            "device_trust_score": 0.15,
            "device_is_new": True,
            "ip_risk_score": 0.89,
            "geo_distance_km": 1200.0,
            "geo_velocity_kmh": 1100.0,
            "tx_count_1h": 6,
            "tx_count_24h": 7,
            "amount_sum_24h": 75000.0,
            "avg_amount_30d": 2000.0,
            "account_age_days": 14,
            "failed_attempts_1h": 3,
            "is_synthetic": True,
        }
    return {
        "external_tx_id": ext_id,
        "merchant_id": "mer_nova_retail",
        "amount": 1200.0,
        "currency": "INR",
        "event_timestamp": datetime(2026, 12, 3, 14, 0, tzinfo=UTC).isoformat(),
        "payment_method_category": "upi",
        "merchant_category": "ecommerce_retail",
        "is_international": False,
        "device_id_hash": "dev_norm_01",
        "device_trust_score": 0.94,
        "device_is_new": False,
        "ip_risk_score": 0.05,
        "geo_distance_km": 3.0,
        "geo_velocity_kmh": 5.0,
        "tx_count_1h": 1,
        "tx_count_24h": 2,
        "amount_sum_24h": 1200.0,
        "avg_amount_30d": 1400.0,
        "account_age_days": 400,
        "failed_attempts_1h": 0,
        "is_synthetic": True,
    }


def test_full_alert_case_resolution_and_analytics_flow(
    client: TestClient, db_session: Session
) -> None:
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    viewer_headers = login_and_get_headers(client, "viewer.mer1@smartfraud.ai")

    tx_flag = client.post(
        "/api/v1/transactions/analyze", json=_sample_tx("syn_flow_1", True), headers=headers
    ).json()
    tx_ok = client.post(
        "/api/v1/transactions/analyze", json=_sample_tx("syn_flow_2", False), headers=headers
    ).json()
    assert tx_ok["alert_id"] is None
    alert_id = tx_flag["alert_id"]
    assert alert_id is not None

    # Viewer cannot inspect audit logs or mutate cases
    assert client.get("/api/v1/audit-logs", headers=viewer_headers).status_code == 403
    assert (
        client.patch(
            f"/api/v1/alerts/{alert_id}", json={"status": "acknowledged"}, headers=viewer_headers
        ).status_code
        == 403
    )

    # Analyst creates case and resolves as false positive
    case_resp = client.post(
        "/api/v1/cases",
        json={
            "transaction_id": tx_flag["id"],
            "alert_id": alert_id,
            "title": "Verify high-value travel/retail spike",
            "priority": "high",
            "initial_note": "Contacted merchant risk desk in sandbox.",
        },
        headers=headers,
    )
    assert case_resp.status_code == 201
    case_id = case_resp.json()["id"]
    assert len(case_resp.json()["notes"]) == 1

    patch_resp = client.patch(
        f"/api/v1/cases/{case_id}",
        json={
            "status": "resolved_false_positive",
            "resolution_summary": "Confirmed benign simulated holiday purchase.",
            "note": "Closing as false positive.",
        },
        headers=headers,
    )
    assert patch_resp.status_code == 200
    updated_case = patch_resp.json()
    assert updated_case["status"] == "resolved_false_positive"
    assert updated_case["resolved_at"] is not None
    assert len(updated_case["notes"]) == 2

    # Analytics reflects actual DB records dynamically
    analytics = client.get("/api/v1/analytics/overview", headers=headers).json()
    assert analytics["total_transactions"] == 2
    assert analytics["flagged_transactions"] == 1
    assert analytics["allowed_transactions"] == 1
    assert analytics["case_review_outcomes"]["resolved_false_positive"] == 1
    assert analytics["case_review_outcomes"]["false_positive_rate_in_reviewed"] == 1.0

    # Model metrics & drift check
    model_metrics = client.get("/api/v1/models/metrics", headers=headers).json()
    assert model_metrics["active_model_version"] == "v1.0.0"
    assert model_metrics["live_sample_size"] == 2
    assert len(model_metrics["drift_monitoring"]) >= 5

    # Audit log chain verifies cleanly, and tampering is detected
    audit_resp = client.get("/api/v1/audit-logs", headers=headers).json()
    assert audit_resp["chain_valid"] is True
    assert audit_resp["total"] >= 3

    first_row = db_session.execute(select(AuditLog).order_by(AuditLog.seq_no.asc()).limit(1)).scalar_one()
    first_row.action = "tampered.action"
    db_session.commit()
    valid_after_tamper, broken_seq = verify_audit_chain(db_session)
    assert valid_after_tamper is False
    assert broken_seq == 1
