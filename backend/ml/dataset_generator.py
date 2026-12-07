"""Reproducible, strictly causal synthetic payment risk dataset generator.

DISCLAIMER:
This module generates 100% SYNTHETIC transaction records for research, testing,
and demonstration of SmartFraud AI. It contains NO real customer data, NO real
payment cardholder data, and NO real merchant transaction history.

License: MIT (within this repository)
Label Definition (`is_fraud`):
  Binary indicator (0 = benign synthetic event, 1 = simulated adversarial event)
  emulating four common payment risk typologies:
    1. Card/UPI velocity testing bursts
    2. Account takeover (new unrecognized device + high-risk IP + high value)
    3. Impossible travel geolocation anomalies
    4. Early-account high-value digital-goods cash-out
  Overlapping legitimate high-value scenarios (travel bookings, flash-sale bursts,
  new-device normal checkouts) and stochastic label noise are explicitly included
  so evaluation reflects realistic class overlap rather than trivial separation.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

PAYMENT_METHODS = ["upi", "card_tokenized", "netbanking", "wallet"]
MERCHANT_CATEGORIES = [
    "ecommerce_retail",
    "digital_goods",
    "travel_booking",
]
CURRENCIES = ["INR", "USD", "SGD"]


@dataclass
class AccountState:
    """Strictly causal rolling per-account historical state prior to current event."""

    recent_timestamps: list[float]
    recent_amounts_24h: list[tuple[float, float]]
    total_amount_30d: float
    total_count_30d: int
    account_age_days_at_start: int
    base_avg_amount: float


def generate_synthetic_dataset(
    *,
    num_events: int = 20000,
    num_accounts: int = 1200,
    seed: int = 42,
    start_time: datetime | None = None,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Generate chronologically ordered synthetic transactions without future leakage."""
    rng = np.random.default_rng(seed)
    t0 = start_time or datetime(2026, 11, 1, 0, 0, 0, tzinfo=UTC)
    horizon_seconds = 30 * 24 * 3600

    # Generate monotonically increasing timestamps across 30 days
    raw_offsets = np.sort(rng.uniform(0, horizon_seconds, size=num_events))

    # Initialize synthetic account histories
    accounts: dict[int, AccountState] = {}
    for acc_id in range(num_accounts):
        accounts[acc_id] = AccountState(
            recent_timestamps=[],
            recent_amounts_24h=[],
            total_amount_30d=0.0,
            total_count_30d=0,
            account_age_days_at_start=int(rng.integers(1, 900)),
            base_avg_amount=float(np.exp(rng.normal(7.6, 0.75))),  # ~2,000 INR typical
        )

    rows: list[dict[str, Any]] = []
    scenario_counts: dict[str, int] = {
        "normal": 0,
        "legit_high_value_travel": 0,
        "legit_new_device_spike": 0,
        "fraud_velocity_burst": 0,
        "fraud_ato_new_device": 0,
        "fraud_geo_impossible": 0,
        "fraud_young_cashout": 0,
    }

    for idx in range(num_events):
        offset_sec = float(raw_offsets[idx])
        ts = t0 + timedelta(seconds=offset_sec)
        acc_id = int(rng.integers(0, num_accounts))
        state = accounts[acc_id]

        # Prune causal rolling windows strictly before current timestamp
        cutoff_1h = offset_sec - 3600.0
        cutoff_24h = offset_sec - 86400.0
        state.recent_timestamps = [t for t in state.recent_timestamps if t >= cutoff_24h]
        state.recent_amounts_24h = [
            (t, a) for (t, a) in state.recent_amounts_24h if t >= cutoff_24h
        ]

        tx_count_1h = sum(1 for t in state.recent_timestamps if t >= cutoff_1h)
        tx_count_24h = len(state.recent_timestamps)
        amount_sum_24h = float(sum(a for _, a in state.recent_amounts_24h))
        avg_amount_30d = (
            state.total_amount_30d / state.total_count_30d
            if state.total_count_30d > 0
            else state.base_avg_amount
        )
        account_age_days = state.account_age_days_at_start + int(offset_sec // 86400)

        # Sample scenario (target ~2.8% fraud prevalence + hard benign edge cases)
        u = float(rng.random())
        if u < 0.0085:
            scenario = "fraud_velocity_burst"
        elif u < 0.0170:
            scenario = "fraud_ato_new_device"
        elif u < 0.0230:
            scenario = "fraud_geo_impossible"
        elif u < 0.0285:
            scenario = "fraud_young_cashout"
        elif u < 0.0550:
            scenario = "legit_high_value_travel"
        elif u < 0.0800:
            scenario = "legit_new_device_spike"
        else:
            scenario = "normal"

        merchant_cat = str(rng.choice(MERCHANT_CATEGORIES, p=[0.55, 0.25, 0.20]))
        pay_method = str(rng.choice(PAYMENT_METHODS, p=[0.48, 0.30, 0.12, 0.10]))
        currency = "INR"
        is_international = False

        if scenario == "normal":
            amount = float(np.clip(rng.normal(avg_amount_30d, avg_amount_30d * 0.45), 50.0, 45000.0))
            device_is_new = bool(rng.random() < 0.06)
            device_trust_score = float(np.clip(rng.beta(8, 2) if not device_is_new else rng.beta(4, 3), 0.15, 0.99))
            ip_risk_score = float(np.clip(rng.beta(1.5, 9), 0.01, 0.68))
            geo_distance_km = float(np.clip(rng.exponential(18.0), 0.0, 220.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(0.5, 6.0), 0.0, 180.0))
            failed_attempts_1h = int(rng.choice([0, 1], p=[0.93, 0.07]))
            is_international = bool(rng.random() < 0.04)
            if is_international:
                currency = str(rng.choice(["USD", "SGD"]))
            fraud_prob_latent = 0.002

        elif scenario == "legit_high_value_travel":
            merchant_cat = "travel_booking"
            pay_method = str(rng.choice(["card_tokenized", "netbanking"], p=[0.7, 0.3]))
            amount = float(np.clip(avg_amount_30d * rng.uniform(3.2, 7.5), 12000.0, 110000.0))
            device_is_new = bool(rng.random() < 0.12)
            device_trust_score = float(np.clip(rng.beta(7, 2.2), 0.35, 0.99))
            ip_risk_score = float(np.clip(rng.beta(2.0, 6.5), 0.03, 0.62))
            geo_distance_km = float(np.clip(rng.uniform(120.0, 1400.0), 50.0, 2000.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(2.5, 14.0), 15.0, 650.0))
            failed_attempts_1h = int(rng.choice([0, 1, 2], p=[0.78, 0.17, 0.05]))
            is_international = bool(rng.random() < 0.40)
            currency = str(rng.choice(["INR", "USD", "SGD"], p=[0.6, 0.25, 0.15]))
            fraud_prob_latent = 0.03

        elif scenario == "legit_new_device_spike":
            device_is_new = True
            device_trust_score = float(np.clip(rng.beta(4.5, 3.0), 0.30, 0.92))
            ip_risk_score = float(np.clip(rng.beta(2.5, 5.5), 0.05, 0.66))
            amount = float(np.clip(avg_amount_30d * rng.uniform(1.8, 5.0), 2500.0, 55000.0))
            geo_distance_km = float(np.clip(rng.exponential(35.0), 0.0, 300.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(0.5, 5.0), 0.0, 240.0))
            failed_attempts_1h = int(rng.choice([0, 1, 2], p=[0.65, 0.25, 0.10]))
            tx_count_1h = max(tx_count_1h, int(rng.integers(2, 5)))
            fraud_prob_latent = 0.04

        elif scenario == "fraud_velocity_burst":
            pay_method = str(rng.choice(["upi", "card_tokenized"], p=[0.55, 0.45]))
            tx_count_1h = max(tx_count_1h, int(rng.integers(4, 12)))
            tx_count_24h = max(tx_count_24h, tx_count_1h + int(rng.integers(1, 8)))
            amount = float(np.clip(rng.uniform(400.0, 18000.0), 200.0, 35000.0))
            device_is_new = bool(rng.random() < 0.65)
            device_trust_score = float(np.clip(rng.beta(2.0, 5.5), 0.05, 0.65))
            ip_risk_score = float(np.clip(rng.beta(5.0, 2.5), 0.35, 0.99))
            geo_distance_km = float(np.clip(rng.exponential(90.0), 1.0, 900.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(0.3, 4.0), 0.0, 800.0))
            failed_attempts_1h = int(rng.integers(2, 7))
            fraud_prob_latent = 0.92

        elif scenario == "fraud_ato_new_device":
            merchant_cat = str(rng.choice(["digital_goods", "ecommerce_retail"], p=[0.65, 0.35]))
            device_is_new = True
            device_trust_score = float(np.clip(rng.beta(1.5, 6.5), 0.02, 0.42))
            ip_risk_score = float(np.clip(rng.beta(6.5, 1.8), 0.58, 0.99))
            amount = float(np.clip(avg_amount_30d * rng.uniform(4.5, 12.0), 14000.0, 145000.0))
            geo_distance_km = float(np.clip(rng.uniform(80.0, 2200.0), 30.0, 3500.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(0.4, 6.0), 20.0, 1600.0))
            failed_attempts_1h = int(rng.integers(1, 5))
            is_international = bool(rng.random() < 0.45)
            fraud_prob_latent = 0.95

        elif scenario == "fraud_geo_impossible":
            device_is_new = bool(rng.random() < 0.72)
            device_trust_score = float(np.clip(rng.beta(2.2, 5.0), 0.04, 0.58))
            ip_risk_score = float(np.clip(rng.beta(5.5, 2.2), 0.48, 0.99))
            geo_distance_km = float(np.clip(rng.uniform(650.0, 6500.0), 500.0, 8000.0))
            geo_velocity_kmh = float(np.clip(rng.uniform(950.0, 4200.0), 900.0, 5000.0))
            amount = float(np.clip(avg_amount_30d * rng.uniform(2.5, 9.0), 8000.0, 120000.0))
            failed_attempts_1h = int(rng.integers(1, 4))
            is_international = bool(rng.random() < 0.75)
            currency = str(rng.choice(["INR", "USD", "SGD"], p=[0.4, 0.4, 0.2]))
            fraud_prob_latent = 0.93

        else:  # fraud_young_cashout
            merchant_cat = "digital_goods"
            account_age_days = int(rng.integers(1, 9))
            is_international = True
            currency = str(rng.choice(["USD", "SGD", "INR"], p=[0.45, 0.25, 0.30]))
            amount = float(np.clip(rng.uniform(18000.0, 125000.0), 15000.0, 150000.0))
            device_is_new = bool(rng.random() < 0.80)
            device_trust_score = float(np.clip(rng.beta(2.0, 5.0), 0.05, 0.55))
            ip_risk_score = float(np.clip(rng.beta(5.2, 2.4), 0.45, 0.98))
            geo_distance_km = float(np.clip(rng.uniform(150.0, 3200.0), 40.0, 4000.0))
            geo_velocity_kmh = float(np.clip(geo_distance_km / rng.uniform(0.5, 8.0), 20.0, 2200.0))
            failed_attempts_1h = int(rng.integers(1, 5))
            fraud_prob_latent = 0.90

        is_fraud = int(rng.random() < fraud_prob_latent)
        scenario_counts[scenario] += 1

        rows.append(
            {
                "tx_seq": idx + 1,
                "event_timestamp": ts.isoformat(),
                "amount": round(amount, 2),
                "currency": currency,
                "payment_method_category": pay_method,
                "merchant_category": merchant_cat,
                "is_international": int(is_international),
                "device_trust_score": round(device_trust_score, 4),
                "device_is_new": int(device_is_new),
                "ip_risk_score": round(ip_risk_score, 4),
                "geo_distance_km": round(geo_distance_km, 2),
                "geo_velocity_kmh": round(geo_velocity_kmh, 2),
                "tx_count_1h": int(tx_count_1h),
                "tx_count_24h": int(tx_count_24h),
                "amount_sum_24h": round(amount_sum_24h, 2),
                "avg_amount_30d": round(avg_amount_30d, 2),
                "account_age_days": int(account_age_days),
                "failed_attempts_1h": int(failed_attempts_1h),
                "scenario_tag": scenario,
                "is_fraud": is_fraud,
                "is_synthetic": True,
            }
        )

        # Update causal account history AFTER emitting the current row
        state.recent_timestamps.append(offset_sec)
        state.recent_amounts_24h.append((offset_sec, amount))
        state.total_amount_30d += amount
        state.total_count_30d += 1

    df = pd.DataFrame(rows)
    metadata: dict[str, Any] = {
        "dataset_name": "SmartFraud-Synthetic-PaymentRisk-30D",
        "license": "MIT (synthetic dataset generated in-repo)",
        "is_synthetic": True,
        "seed": seed,
        "num_events": int(len(df)),
        "num_accounts": num_accounts,
        "fraud_count": int(df["is_fraud"].sum()),
        "fraud_rate": round(float(df["is_fraud"].mean()), 6),
        "time_range_start": df["event_timestamp"].iloc[0],
        "time_range_end": df["event_timestamp"].iloc[-1],
        "scenario_counts": scenario_counts,
        "limitations": [
            "100% synthetic distributions; real merchant populations may drift or exhibit novel fraud patterns.",
            "Binary label reflects simulated post-investigation outcomes rather than real bank chargebacks.",
            "Designed for model benchmarking, workflow validation, and threshold engineering.",
        ],
    }
    return df, metadata


def save_synthetic_dataset(output_dir: Path, seed: int = 42, num_events: int = 20000) -> Path:
    """Persist synthetic dataset CSV and provenance JSON metadata."""
    output_dir.mkdir(parents=True, exist_ok=True)
    df, meta = generate_synthetic_dataset(num_events=num_events, seed=seed)
    csv_path = output_dir / "synthetic_transactions_30d.csv"
    meta_path = output_dir / "dataset_provenance.json"
    df.to_csv(csv_path, index=False)
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return csv_path


if __name__ == "__main__":
    default_out = Path(__file__).resolve().parent / "data"
    out_csv = save_synthetic_dataset(default_out)
    print(f"Generated synthetic dataset at {out_csv}")
