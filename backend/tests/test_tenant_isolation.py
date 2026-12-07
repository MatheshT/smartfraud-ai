"""Phase 5 security tests: strict cross-tenant isolation across all merchant-scoped endpoints."""

from datetime import UTC, datetime

from fastapi.testclient import TestClient

from tests.conftest import login_and_get_headers


def _make_tx(merchant_id: str, ext_id: str) -> dict:
    return {
        "external_tx_id": ext_id,
        "merchant_id": merchant_id,
        "amount": 54000.0,
        "currency": "INR",
        "event_timestamp": datetime(2026, 12, 3, 1, 0, tzinfo=UTC).isoformat(),
        "payment_method_category": "card_tokenized",
        "merchant_category": "digital_goods",
        "is_international": True,
        "device_id_hash": "dev_cross_test",
        "device_trust_score": 0.12,
        "device_is_new": True,
        "ip_risk_score": 0.90,
        "geo_distance_km": 1900.0,
        "geo_velocity_kmh": 1500.0,
        "tx_count_1h": 6,
        "tx_count_24h": 8,
        "amount_sum_24h": 95000.0,
        "avg_amount_30d": 2000.0,
        "account_age_days": 5,
        "failed_attempts_1h": 3,
        "is_synthetic": True,
    }


def test_cross_tenant_isolation_for_transactions_alerts_cases_analytics_audit(
    client: TestClient,
) -> None:
    mer1_headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    mer2_headers = login_and_get_headers(client, "analyst.mer2@smartfraud.ai")
    admin_headers = login_and_get_headers(client, "admin@smartfraud.ai")

    # Merchant 1 cannot submit a transaction for Merchant 2
    forbidden_post = client.post(
        "/api/v1/transactions/analyze",
        json=_make_tx("mer_orbit_digital", "syn_cross_01"),
        headers=mer1_headers,
    )
    assert forbidden_post.status_code == 403

    # Merchant 2 submits its own flagged transaction
    mer2_resp = client.post(
        "/api/v1/transactions/analyze",
        json=_make_tx("mer_orbit_digital", "syn_mer2_only_01"),
        headers=mer2_headers,
    )
    assert mer2_resp.status_code == 201
    mer2_tx = mer2_resp.json()
    mer2_tx_id = mer2_tx["id"]
    mer2_alert_id = mer2_tx["alert_id"]
    assert mer2_alert_id is not None

    # Merchant 2 opens a case on its transaction
    mer2_case_resp = client.post(
        "/api/v1/cases",
        json={
            "transaction_id": mer2_tx_id,
            "alert_id": mer2_alert_id,
            "title": "Orbit Digital ATO Investigation",
            "priority": "high",
        },
        headers=mer2_headers,
    )
    assert mer2_case_resp.status_code == 201
    mer2_case_id = mer2_case_resp.json()["id"]

    # Merchant 1 CANNOT see Merchant 2's transaction, alert, case, merchant, analytics, or audit logs
    assert client.get(f"/api/v1/transactions/{mer2_tx_id}", headers=mer1_headers).status_code == 403
    assert (
        client.get("/api/v1/transactions?merchant_id=mer_orbit_digital", headers=mer1_headers).status_code
        == 403
    )
    assert client.get("/api/v1/transactions", headers=mer1_headers).json()["total"] == 0

    assert client.get("/api/v1/alerts", headers=mer1_headers).json()["total"] == 0
    assert (
        client.patch(
            f"/api/v1/alerts/{mer2_alert_id}",
            json={"status": "acknowledged"},
            headers=mer1_headers,
        ).status_code
        == 403
    )

    assert client.get(f"/api/v1/cases/{mer2_case_id}", headers=mer1_headers).status_code == 403
    assert (
        client.patch(
            f"/api/v1/cases/{mer2_case_id}",
            json={"status": "in_review"},
            headers=mer1_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/cases",
            json={"transaction_id": mer2_tx_id, "title": "Cross tenant sneak"},
            headers=mer1_headers,
        ).status_code
        == 403
    )

    assert client.get("/api/v1/merchants/mer_orbit_digital", headers=mer1_headers).status_code == 403
    mer1_merchants = client.get("/api/v1/merchants", headers=mer1_headers).json()
    assert [m["id"] for m in mer1_merchants] == ["mer_nova_retail"]

    assert (
        client.get("/api/v1/analytics/overview?merchant_id=mer_orbit_digital", headers=mer1_headers).status_code
        == 403
    )
    assert client.get("/api/v1/analytics/overview", headers=mer1_headers).json()["total_transactions"] == 0

    mer1_audit = client.get("/api/v1/audit-logs", headers=mer1_headers).json()
    assert all(item["merchant_id"] == "mer_nova_retail" for item in mer1_audit["items"])

    # Admin CAN inspect platform-wide across merchants
    admin_txs = client.get("/api/v1/transactions", headers=admin_headers).json()
    assert admin_txs["total"] == 1
    assert len(client.get("/api/v1/merchants", headers=admin_headers).json()) == 3
