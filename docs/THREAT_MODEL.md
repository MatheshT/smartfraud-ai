# SmartFraud AI — Security Architecture & Threat Model

## 1. Security Posture & Design Principles
SmartFraud AI operates strictly as a **defensive payment risk evaluation and investigation platform** on synthetic or authorized sandbox events. It enforces defense-in-depth across identity, tenant isolation, input sanitization, AI boundaries, and auditability.

## 2. STRIDE Threat Matrix & Mitigations

| Threat | Attack Vector | Mitigation Implemented | Residual Limitation |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Stolen/forged JWT, brute-force login, reused logged-out token | HS256 JWT signed via `JWT_SECRET_KEY`; bcrypt (`rounds=12`) password hashing; sliding-window login rate limiter (`429`); `revoked_tokens` JTI revocation check on every authenticated request | Local demo password in `.env.example` must be rotated in production |
| **Tampering** | Altering stored audit history or injecting prohibited card/PAN fields | Append-only `audit_logs` table with canonical SHA-256 hash chaining (`prev_hash`, `entry_hash`) + verification check; Pydantic `extra="forbid"` and PAN/CVV regex rejection | Privileged DB superuser can rewrite DB tables unless logs are shipped to external WORM storage |
| **Repudiation** | Analyst denies changing case status or generating demo events | Every login, failed login, logout, transaction score, alert update, case creation/update, AI explanation, and demo reset logs actor identity, timestamp, and outcome | Single-node clock skew if horizontally scaled without NTP |
| **Information Disclosure** | Cross-tenant IDOR (`mer_nova_retail` querying `mer_orbit_digital`), stack trace leakage, PII exposure | `resolve_merchant_scope()` and `assert_merchant_access()` enforce `403 Forbidden` across every query & mutation; global exception handler returns opaque `request_id` on 500s; AI receives minimal bucketed telemetry only | Browser `localStorage` JWT storage requires strict XSS hygiene and CSP headers |
| **Denial of Service** | High-volume `/analyze` or `/auth/login` flood | Sliding-window rate limiter (in-memory or Redis-backed); pagination caps (`page_size <= 100`); batch cap (`<= 100` items); bounded AI output tokens & HTTP timeouts | Single-process in-memory limiter does not share state across replicas unless `REDIS_URL` is configured |
| **Elevation of Privilege / Prompt Injection** | `viewer` attempting mutations; malicious text in `sanitized_note` or `analyst_question` trying to force Gemini to output `allow` or set `risk_score=0` | `require_roles("admin", "analyst")` RBAC checks; LLM **never** computes risk scores; untrusted inputs sanitized, stripped of control chars, isolated inside `<UNTRUSTED_TRANSACTION_DATA>`, and validated by Pydantic + forbidden-pattern guard with automatic fallback | Advanced semantic prompt injection could still phrase misleading narrative prose despite schema/policy checks—hence mandatory analyst verification disclaimer |

## 3. Sensitive Data Handling
- **Zero Cardholder Data:** Card numbers (PAN), CVV/CVC, PINs, and raw bank credentials are rejected by request schemas (`422 Unprocessable Entity`).
- **CORS Allowlist:** Wildcard `*` origin is explicitly prohibited in `Settings.validate_cors_origins`.
- **Security Headers:** Every response includes `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`.
