"""Phase 8 backend tests: synthetic demo generator, replay stream, and safe tenant reset."""

from fastapi.testclient import TestClient

from tests.conftest import login_and_get_headers


def test_demo_generate_replay_and_reset_preserves_audit_trail(client: TestClient) -> None:
    headers = login_and_get_headers(client, "analyst.mer1@smartfraud.ai")
    viewer_headers = login_and_get_headers(client, "viewer.mer1@smartfraud.ai")

    # Viewer cannot trigger demo generation or reset
    assert (
        client.post("/api/v1/demo/generate", json={"count": 3}, headers=viewer_headers).status_code
        == 403
    )
    assert client.post("/api/v1/demo/reset", json={}, headers=viewer_headers).status_code == 403

    # Replay 6 curated events
    replay_resp = client.post("/api/v1/demo/replay", json={}, headers=headers)
    assert replay_resp.status_code == 200
    replay_body = replay_resp.json()
    assert replay_body["generated_count"] == 6
    assert replay_body["merchant_id"] == "mer_nova_retail"
    assert all(ev["is_synthetic"] is True for ev in replay_body["events"])

    decisions = {ev["assessment"]["decision"] for ev in replay_body["events"]}
    assert "allow" in decisions
    assert "flag" in decisions

    # Generate 4 more balanced synthetic events
    gen_resp = client.post(
        "/api/v1/demo/generate",
        json={"count": 4, "scenario_mix": "balanced"},
        headers=headers,
    )
    assert gen_resp.status_code == 200
    assert gen_resp.json()["generated_count"] == 4

    txs_before = client.get("/api/v1/transactions", headers=headers).json()
    assert txs_before["total"] == 10

    # Reset demo data for tenant
    reset_resp = client.post("/api/v1/demo/reset", json={}, headers=headers)
    assert reset_resp.status_code == 200
    reset_body = reset_resp.json()
    assert reset_body["deleted_transactions"] == 10
    assert reset_body["audit_logs_preserved"] is True

    txs_after = client.get("/api/v1/transactions", headers=headers).json()
    assert txs_after["total"] == 0

    # Audit logs still preserved & chain intact
    audit_after = client.get("/api/v1/audit-logs", headers=headers).json()
    assert audit_after["chain_valid"] is True
    assert any(item["action"] == "demo.reset" for item in audit_after["items"])
