"""End-to-end API flow verification for the primary SmartFraud AI analyst journey."""

from fastapi.testclient import TestClient

from tests.conftest import login_and_get_headers


def test_primary_demo_end_to_end_journey(client: TestClient) -> None:
    """Verify full lifecycle: login -> replay -> inspect -> AI explain -> alert -> case -> analytics -> audit -> reset."""
    # 1. Login with documented demo credentials
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")

    # 2. Replay curated synthetic events
    replay = client.post("/api/v1/demo/replay", json={}, headers=headers)
    assert replay.status_code == 200
    events = replay.json()["events"]
    assert len(events) == 6

    flagged = [ev for ev in events if ev["assessment"]["decision"] == "flag"]
    assert len(flagged) >= 2
    target_tx = flagged[0]
    tx_id = target_tx["id"]
    alert_id = target_tx["alert_id"]
    assert alert_id is not None

    # 3. Inspect Transaction Detail
    detail = client.get(f"/api/v1/transactions/{tx_id}", headers=headers).json()
    assert detail["assessment"]["model_version"] == "v1.0.0"
    assert len(detail["assessment"]["rule_matches"]) >= 1
    assert len(detail["assessment"]["feature_contributions"]) >= 1

    # 4. Generate AI Explanation (graceful fallback without API key)
    ai_resp = client.post(
        "/api/v1/ai/explain",
        json={"transaction_id": tx_id, "analyst_question": "Summarize top evidence."},
        headers=headers,
    )
    assert ai_resp.status_code == 200
    assert ai_resp.json()["ai_generated"] is True

    # 5. Inspect Risk Alerts & Open Case
    alerts = client.get("/api/v1/alerts?status=open", headers=headers).json()
    assert alerts["total"] >= 2

    case_resp = client.post(
        "/api/v1/cases",
        json={
            "transaction_id": tx_id,
            "alert_id": alert_id,
            "title": "E2E Primary Demo Investigation",
            "priority": "critical",
            "initial_note": "Investigating flagged synthetic replay event.",
        },
        headers=headers,
    )
    assert case_resp.status_code == 201
    case_id = case_resp.json()["id"]

    # 6. Resolve Case as Confirmed Fraud
    resolved = client.patch(
        f"/api/v1/cases/{case_id}",
        json={
            "status": "resolved_fraud",
            "resolution_summary": "Confirmed synthetic attack pattern.",
            "note": "Escalation documented.",
        },
        headers=headers,
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved_fraud"

    # 7. Verify Live Analytics & Model Metrics
    analytics = client.get("/api/v1/analytics/overview", headers=headers).json()
    assert analytics["total_transactions"] == 6
    assert analytics["case_review_outcomes"]["resolved_fraud"] == 1
    assert analytics["case_review_outcomes"]["false_positive_rate_in_reviewed"] == 0.0

    models = client.get("/api/v1/models/metrics", headers=headers).json()
    assert models["live_sample_size"] == 6

    # 8. Verify Audit Chain & Safe Demo Reset
    audit = client.get("/api/v1/audit-logs", headers=headers).json()
    assert audit["chain_valid"] is True

    reset = client.post("/api/v1/demo/reset", json={}, headers=headers).json()
    assert reset["deleted_transactions"] == 6
    assert reset["audit_logs_preserved"] is True
