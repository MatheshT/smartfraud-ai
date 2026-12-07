"""Database seed utilities for demo merchants, users, and configurable risk rules."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.models import Merchant, RiskRule, User

DEFAULT_MERCHANTS = [
    {
        "id": "mer_nova_retail",
        "name": "NovaCart Retail Pvt Ltd",
        "category": "ecommerce_retail",
        "risk_tier": "medium",
        "status": "active",
        "country": "IN",
    },
    {
        "id": "mer_orbit_digital",
        "name": "Orbit Digital Goods",
        "category": "digital_goods",
        "risk_tier": "high",
        "status": "monitoring",
        "country": "IN",
    },
    {
        "id": "mer_skyline_travel",
        "name": "Skyline Voyages",
        "category": "travel_booking",
        "risk_tier": "medium",
        "status": "active",
        "country": "SG",
    },
]

DEFAULT_RISK_RULES = [
    {
        "id": "RULE_VELOCITY_1H",
        "name": "High 1-Hour Transaction Velocity",
        "description": "Triggers when account executes 5 or more transactions within 1 hour.",
        "severity": "high",
        "points": 25.0,
        "enabled": True,
        "config_json": {"min_tx_count_1h": 5},
    },
    {
        "id": "RULE_FAILED_AUTH_BURST",
        "name": "Failed Attempt Burst",
        "description": "Triggers on 3 or more failed attempts in the preceding hour.",
        "severity": "high",
        "points": 22.0,
        "enabled": True,
        "config_json": {"min_failed_attempts_1h": 3},
    },
    {
        "id": "RULE_NEW_DEVICE_HIGH_IP",
        "name": "New Device + High-Risk IP",
        "description": "Unrecognized device paired with elevated IP risk score (>= 0.70).",
        "severity": "critical",
        "points": 30.0,
        "enabled": True,
        "config_json": {"min_ip_risk_score": 0.70},
    },
    {
        "id": "RULE_AMOUNT_SPIKE",
        "name": "Abnormal Amount vs 30-Day Baseline",
        "description": "Transaction amount >= 6x historical 30-day average and >= 15,000.",
        "severity": "medium",
        "points": 18.0,
        "enabled": True,
        "config_json": {"min_ratio": 6.0, "min_amount": 15000.0},
    },
    {
        "id": "RULE_GEO_IMPOSSIBLE",
        "name": "Impossible Geo-Velocity Travel",
        "description": "Geolocation shift >= 500 km at implied speed >= 900 km/h.",
        "severity": "critical",
        "points": 32.0,
        "enabled": True,
        "config_json": {"min_velocity_kmh": 900.0, "min_distance_km": 500.0},
    },
    {
        "id": "RULE_LOW_DEVICE_TRUST",
        "name": "Untrusted Device Fingerprint",
        "description": "Device trust score is at or below 0.25.",
        "severity": "medium",
        "points": 16.0,
        "enabled": True,
        "config_json": {"max_device_trust_score": 0.25},
    },
    {
        "id": "RULE_YOUNG_ACCOUNT_INTL",
        "name": "New Account High-Value International",
        "description": "Account <= 7 days old initiating international checkout >= 20,000.",
        "severity": "high",
        "points": 20.0,
        "enabled": True,
        "config_json": {"max_account_age_days": 7, "min_amount": 20000.0},
    },
]


def seed_reference_data(db: Session) -> None:
    """Idempotently seed demo merchants, users, and risk rules."""
    settings = get_settings()
    demo_password_hash = hash_password(settings.demo_default_password)

    for m_data in DEFAULT_MERCHANTS:
        if db.get(Merchant, m_data["id"]) is None:
            db.add(Merchant(**m_data))
    db.flush()

    demo_users = [
        {
            "id": "usr_admin_01",
            "email": "admin@smartfraud.ai",
            "full_name": "Priya Nair (Platform Risk Admin)",
            "role": "admin",
            "merchant_id": None,
        },
        {
            "id": "usr_analyst_mer1",
            "email": "analyst.mer1@smartfraud.ai",
            "full_name": "Rohan Mehta (NovaCart Analyst)",
            "role": "analyst",
            "merchant_id": "mer_nova_retail",
        },
        {
            "id": "usr_analyst_mer2",
            "email": "analyst.mer2@smartfraud.ai",
            "full_name": "Ananya Rao (Orbit Digital Analyst)",
            "role": "analyst",
            "merchant_id": "mer_orbit_digital",
        },
        {
            "id": "usr_viewer_mer1",
            "email": "viewer.mer1@smartfraud.ai",
            "full_name": "Vikram Iyer (NovaCart Viewer)",
            "role": "viewer",
            "merchant_id": "mer_nova_retail",
        },
    ]

    for u_data in demo_users:
        existing_user = db.execute(
            select(User).where(User.email == u_data["email"])
        ).scalar_one_or_none()
        if existing_user is None:
            db.add(
                User(
                    id=u_data["id"],
                    email=u_data["email"],
                    full_name=u_data["full_name"],
                    password_hash=demo_password_hash,
                    role=u_data["role"],
                    merchant_id=u_data["merchant_id"],
                    is_active=True,
                )
            )

    for r_data in DEFAULT_RISK_RULES:
        if db.get(RiskRule, r_data["id"]) is None:
            db.add(RiskRule(**r_data))

    db.commit()
