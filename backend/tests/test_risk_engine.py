"""Phase 4 tests: deterministic rules, ML runtime separation, and reproducible risk scoring."""

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.services.risk_engine import evaluate_transaction_risk


def _benign_event() -> dict:
    return {
        "external_tx_id": "syn_benign_001",
        "merchant_id": "mer_nova_retail",
        "amount": 1450.0,
        "currency": "INR",
        "event_timestamp": datetime(2026, 12, 1, 14, 30, tzinfo=UTC),
        "payment_method_category": "upi",
        "merchant_category": "ecommerce_retail",
        "is_international": False,
        "device_id_hash": "dev_hash_trusted_01",
        "device_trust_score": 0.92,
        "device_is_new": False,
        "ip_risk_score": 0.06,
        "geo_distance_km": 4.2,
        "geo_velocity_kmh": 8.0,
        "tx_count_1h": 1,
        "tx_count_24h": 2,
        "amount_sum_24h": 1450.0,
        "avg_amount_30d": 1500.0,
        "account_age_days": 320,
        "failed_attempts_1h": 0,
        "is_synthetic": True,
    }


def _suspicious_ato_event() -> dict:
    return {
        "external_tx_id": "syn_ato_999",
        "merchant_id": "mer_orbit_digital",
        "amount": 64000.0,
        "currency": "USD",
        "event_timestamp": datetime(2026, 12, 1, 2, 15, tzinfo=UTC),
        "payment_method_category": "card_tokenized",
        "merchant_category": "digital_goods",
        "is_international": True,
        "device_id_hash": "dev_hash_new_untrusted",
        "device_trust_score": 0.14,
        "device_is_new": True,
        "ip_risk_score": 0.91,
        "geo_distance_km": 2400.0,
        "geo_velocity_kmh": 1650.0,
        "tx_count_1h": 6,
        "tx_count_24h": 9,
        "amount_sum_24h": 98000.0,
        "avg_amount_30d": 2200.0,
        "account_age_days": 3,
        "failed_attempts_1h": 4,
        "is_synthetic": True,
    }


def test_risk_engine_reproducibility_and_separation(db_session: Session) -> None:
    benign = evaluate_transaction_risk(_benign_event(), db=db_session)
    suspicious_a = evaluate_transaction_risk(_suspicious_ato_event(), db=db_session)
    suspicious_b = evaluate_transaction_risk(_suspicious_ato_event(), db=db_session)

    # Identical inputs -> exact reproducible scores & decisions (ignoring runtime latency_ms)
    assert suspicious_a["risk_score"] == suspicious_b["risk_score"]
    assert suspicious_a["decision"] == suspicious_b["decision"]
    assert suspicious_a["anomaly_score"] == suspicious_b["anomaly_score"]
    assert suspicious_a["fraud_probability"] == suspicious_b["fraud_probability"]
    assert suspicious_a["rule_matches"] == suspicious_b["rule_matches"]

    assert benign["risk_score"] < 35.0
    assert benign["decision"] == "allow"
    assert benign["risk_level"] == "low"

    assert suspicious_a["risk_score"] >= 70.0
    assert suspicious_a["decision"] == "flag"
    assert suspicious_a["risk_level"] in ("high", "critical")
    assert suspicious_a["model_version"] == "v1.0.0"
    assert len(suspicious_a["rule_matches"]) >= 4
    assert len(suspicious_a["feature_contributions"]) > 0

    # Anomaly score (IsoForest) and fraud_probability (supervised) are distinct fields in [0, 1]
    assert 0.0 <= suspicious_a["anomaly_score"] <= 1.0
    assert 0.0 <= suspicious_a["fraud_probability"] <= 1.0
    assert benign["anomaly_score"] != benign["fraud_probability"]
