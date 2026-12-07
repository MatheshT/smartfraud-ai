"""Leakage-free feature engineering and preprocessing pipeline shared across train & inference."""

from __future__ import annotations

import math
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

NUMERIC_FEATURES = [
    "amount",
    "log_amount",
    "is_international",
    "hour_sin",
    "hour_cos",
    "is_night_utc",
    "device_trust_score",
    "device_is_new",
    "ip_risk_score",
    "geo_distance_km",
    "geo_velocity_kmh",
    "tx_count_1h",
    "tx_count_24h",
    "amount_sum_24h",
    "avg_amount_30d",
    "amount_vs_avg_ratio",
    "velocity_ratio_1h_24h",
    "account_age_days",
    "failed_attempts_1h",
    "new_device_x_ip_risk",
]

CATEGORICAL_FEATURES = [
    "payment_method_category",
    "merchant_category",
    "currency",
]

RAW_INPUT_FEATURES = [
    "amount",
    "currency",
    "payment_method_category",
    "merchant_category",
    "is_international",
    "event_timestamp",
    "device_trust_score",
    "device_is_new",
    "ip_risk_score",
    "geo_distance_km",
    "geo_velocity_kmh",
    "tx_count_1h",
    "tx_count_24h",
    "amount_sum_24h",
    "avg_amount_30d",
    "account_age_days",
    "failed_attempts_1h",
]

FEATURE_HUMAN_LABELS = {
    "amount": "Transaction Amount",
    "log_amount": "Log Transaction Amount",
    "is_international": "International Transaction",
    "hour_sin": "Time of Day (Cycle Sin)",
    "hour_cos": "Time of Day (Cycle Cos)",
    "is_night_utc": "Late-Night UTC Window",
    "device_trust_score": "Device Trust Score",
    "device_is_new": "Unrecognized / New Device",
    "ip_risk_score": "IP Reputation Risk Score",
    "geo_distance_km": "Geolocation Distance (km)",
    "geo_velocity_kmh": "Implied Travel Speed (km/h)",
    "tx_count_1h": "1-Hour Transaction Velocity",
    "tx_count_24h": "24-Hour Transaction Velocity",
    "amount_sum_24h": "24-Hour Cumulative Spend",
    "avg_amount_30d": "30-Day Average Spend",
    "amount_vs_avg_ratio": "Spend Multiplier vs 30d Avg",
    "velocity_ratio_1h_24h": "1h/24h Velocity Concentration",
    "account_age_days": "Account Age (Days)",
    "failed_attempts_1h": "Failed Attempts (1h)",
    "new_device_x_ip_risk": "New Device + IP Risk Interaction",
    "payment_method_category": "Payment Method Category",
    "merchant_category": "Merchant Category",
    "currency": "Currency",
}


def engineer_features_df(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Transform raw transaction columns into deterministic model-ready features."""
    df = raw_df.copy()

    # Parse timestamps safely
    timestamps = pd.to_datetime(df["event_timestamp"], utc=True)
    hours = timestamps.dt.hour.astype(float)

    amount = pd.to_numeric(df["amount"], errors="coerce").fillna(0.0).clip(lower=0.0)
    avg_30d = pd.to_numeric(df["avg_amount_30d"], errors="coerce").fillna(0.0).clip(lower=0.0)
    tx_1h = pd.to_numeric(df["tx_count_1h"], errors="coerce").fillna(0.0).clip(lower=0.0)
    tx_24h = pd.to_numeric(df["tx_count_24h"], errors="coerce").fillna(0.0).clip(lower=0.0)
    device_new = pd.to_numeric(df["device_is_new"], errors="coerce").fillna(0.0)
    ip_risk = pd.to_numeric(df["ip_risk_score"], errors="coerce").fillna(0.0).clip(0.0, 1.0)

    out = pd.DataFrame(index=df.index)
    out["amount"] = amount
    out["log_amount"] = np.log1p(amount)
    out["is_international"] = pd.to_numeric(df["is_international"], errors="coerce").fillna(0).astype(float)
    out["hour_sin"] = np.sin(2.0 * math.pi * hours / 24.0)
    out["hour_cos"] = np.cos(2.0 * math.pi * hours / 24.0)
    out["is_night_utc"] = ((hours >= 23.0) | (hours <= 4.0)).astype(float)
    out["device_trust_score"] = (
        pd.to_numeric(df["device_trust_score"], errors="coerce").fillna(0.5).clip(0.0, 1.0)
    )
    out["device_is_new"] = device_new.astype(float)
    out["ip_risk_score"] = ip_risk
    out["geo_distance_km"] = (
        pd.to_numeric(df["geo_distance_km"], errors="coerce").fillna(0.0).clip(lower=0.0)
    )
    out["geo_velocity_kmh"] = (
        pd.to_numeric(df["geo_velocity_kmh"], errors="coerce").fillna(0.0).clip(lower=0.0)
    )
    out["tx_count_1h"] = tx_1h
    out["tx_count_24h"] = tx_24h
    out["amount_sum_24h"] = (
        pd.to_numeric(df["amount_sum_24h"], errors="coerce").fillna(0.0).clip(lower=0.0)
    )
    out["avg_amount_30d"] = avg_30d
    out["amount_vs_avg_ratio"] = amount / np.maximum(avg_30d, 100.0)
    out["velocity_ratio_1h_24h"] = tx_1h / np.maximum(tx_24h, 1.0)
    out["account_age_days"] = (
        pd.to_numeric(df["account_age_days"], errors="coerce").fillna(30.0).clip(lower=0.0)
    )
    out["failed_attempts_1h"] = (
        pd.to_numeric(df["failed_attempts_1h"], errors="coerce").fillna(0.0).clip(lower=0.0)
    )
    out["new_device_x_ip_risk"] = out["device_is_new"] * out["ip_risk_score"]

    for col in CATEGORICAL_FEATURES:
        out[col] = df[col].astype(str).fillna("unknown")

    return out


def build_preprocessor() -> ColumnTransformer:
    """Create unfitted scikit-learn ColumnTransformer (must be fit strictly on train data)."""
    numeric_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipe, NUMERIC_FEATURES),
            ("cat", categorical_pipe, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )


def raw_event_to_dataframe(event: dict[str, Any]) -> pd.DataFrame:
    """Normalize a single validated API transaction event into a 1-row DataFrame."""
    ts = event.get("event_timestamp")
    if isinstance(ts, datetime):
        ts_val = ts.astimezone(UTC).isoformat()
    else:
        ts_val = str(ts)

    row = {
        "amount": float(event["amount"]),
        "currency": str(event["currency"]),
        "payment_method_category": str(event["payment_method_category"]),
        "merchant_category": str(event["merchant_category"]),
        "is_international": int(bool(event["is_international"])),
        "event_timestamp": ts_val,
        "device_trust_score": float(event["device_trust_score"]),
        "device_is_new": int(bool(event["device_is_new"])),
        "ip_risk_score": float(event["ip_risk_score"]),
        "geo_distance_km": float(event["geo_distance_km"]),
        "geo_velocity_kmh": float(event["geo_velocity_kmh"]),
        "tx_count_1h": int(event["tx_count_1h"]),
        "tx_count_24h": int(event["tx_count_24h"]),
        "amount_sum_24h": float(event["amount_sum_24h"]),
        "avg_amount_30d": float(event["avg_amount_30d"]),
        "account_age_days": int(event["account_age_days"]),
        "failed_attempts_1h": int(event["failed_attempts_1h"]),
    }
    return pd.DataFrame([row])
