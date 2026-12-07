"""Phase 4 API tests: transaction ingestion, PII/PAN rejection, batch, and RBAC."""

from datetime import UTC, datetime

from fastapi.testclient import TestClient

from tests.conftest import login_and_get_headers


def _sample_tx_payload(merchant_id: str = "mer_nova_retail", ext_id: str = "syn_tx_1001") -> dict:
    return {
        "external_tx_id": ext_id,
        "merchant_id": merchant_id,
        "amount": 48500.0,
        "currency": "INR",
        "event_timestamp": datetime(2026, 12, 2, 1, 10, tzinfo=UTC).isoformat(),
        "payment_method_category": "upi",
        "merchant_category": "ecommerce_retail",
        "is_international": False,
        "device_id_hash": "dev_abc12345",
        "device_trust_score": 0.18,
        "device_is_new": True,
        "ip_risk_score": 0.88,
        "geo_distance_km": 1150.0,
        "geo_velocity_kmh": 1100.0,
        "tx_count_1h": 6,
        "tx_count_24h": 8,
        "amount_sum_24h": 72000.0,
        "avg_amount_30d": 2500.0,
        "account_age_days": 20,
        "failed_attempts_1h": 3,
        "sanitized_note": "Synthetic ATO test burst",
        "is_synthetic": True,
        "scenario_tag": "fraud_ato_new_device",
    }


def test_analyze_and_retrieve_transaction_and_auto_alert(client: TestClient) -> None:
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")

    resp = client.post(
        "/api/v1/transactions/analyze",
        json=_sample_tx_payload("mer_nova_retail", "syn_tx_flag_01"),
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    detail = resp.json()
    assert detail["is_synthetic"] is True
    assert detail["assessment"]["risk_score"] >= 70.0
    assert detail["assessment"]["decision"] == "flag"
    assert detail["alert_id"] is not None
    assert len(detail["assessment"]["rule_matches"]) >= 3

    tx_id = detail["id"]
    get_resp = client.get(f"/api/v1/transactions/{tx_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == tx_id

    list_resp = client.get("/api/v1/transactions?decision=flag&page=1&page_size=10", headers=headers)
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1


def test_reject_pan_card_number_and_prohibited_fields(client: TestClient) -> None:
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")

    bad_note = _sample_tx_payload("mer_nova_retail", "syn_tx_pan_01")
    bad_note["sanitized_note"] = "Customer card 4111 1111 1111 1111 failed"
    resp1 = client.post("/api/v1/transactions/analyze", json=bad_note, headers=headers)
    assert resp1.status_code == 422

    extra_field = _sample_tx_payload("mer_nova_retail", "syn_tx_cvv_01")
    extra_field["cvv"] = "123"
    resp2 = client.post("/api/v1/transactions/analyze", json=extra_field, headers=headers)
    assert resp2.status_code == 422


def test_viewer_cannot_submit_transactions_and_batch_works_for_analyst(client: TestClient) -> None:
    viewer_headers = login_and_get_headers(client, "viewer.mer1@smartfraud.ai")
    resp_viewer = client.post(
        "/api/v1/transactions/analyze",
        json=_sample_tx_payload("mer_nova_retail", "syn_tx_viewer_01"),
        headers=viewer_headers,
    )
    assert resp_viewer.status_code == 403

    analyst_headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    tx1 = _sample_tx_payload("mer_nova_retail", "syn_batch_01")
    tx2 = _sample_tx_payload("mer_nova_retail", "syn_batch_02")
    tx2["amount"] = 900.0
    tx2["device_is_new"] = False
    tx2["device_trust_score"] = 0.94
    tx2["ip_risk_score"] = 0.05
    tx2["geo_distance_km"] = 2.0
    tx2["geo_velocity_kmh"] = 4.0
    tx2["tx_count_1h"] = 1
    tx2["failed_attempts_1h"] = 0

    batch_resp = client.post(
        "/api/v1/transactions/batch",
        json={"transactions": [tx1, tx2]},
        headers=analyst_headers,
    )
    assert batch_resp.status_code == 201, batch_resp.text
    body = batch_resp.json()
    assert body["processed_count"] == 2
    assert body["results"][0]["decision"] == "flag"
    assert body["results"][1]["decision"] == "allow"
