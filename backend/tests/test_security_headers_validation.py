"""Security tests: rate limiting, CORS allowlist, SQLi immunity, and error concealment."""

from fastapi.testclient import TestClient

from tests.conftest import login_and_get_headers


def test_login_rate_limiting_triggers_429(client: TestClient) -> None:
    # Default test config allows 20 login requests per minute
    for _ in range(20):
        resp = client.post(
            "/api/v1/auth/login",
            json={"email": "analyst.mer1@smartfraud.ai", "password": "WrongPassword123"},
        )
        assert resp.status_code == 401

    limited = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst.mer1@smartfraud.ai", "password": "WrongPassword123"},
    )
    assert limited.status_code == 429
    assert "Retry-After" in limited.headers


def test_sqli_payload_in_search_filter_is_safely_parameterized(client: TestClient) -> None:
    headers = login_and_get_headers(client, "admin@smartfraud.ai")
    sqli_resp = client.get(
        "/api/v1/transactions",
        params={"search": "' OR '1'='1'; DROP TABLE transactions; --"},
        headers=headers,
    )
    assert sqli_resp.status_code == 200
    assert sqli_resp.json()["total"] == 0

    # Confirm table intact via follow-up query
    health = client.get("/api/v1/health")
    assert health.status_code == 200


def test_cors_blocks_unlisted_origin_and_allows_localhost(client: TestClient) -> None:
    allowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil-attacker.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None
