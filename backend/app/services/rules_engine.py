"""Configurable deterministic risk rules engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import RiskRule
from app.db.seed import DEFAULT_RISK_RULES


@dataclass(frozen=True)
class RuleMatchResult:
    rule_id: str
    rule_name: str
    severity: str
    points: float
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "rule_id": self.rule_id,
            "rule_name": self.rule_name,
            "severity": self.severity,
            "points": self.points,
            "reason": self.reason,
        }


def load_active_rules(db: Session | None) -> list[dict[str, Any]]:
    """Load enabled rules from database or fallback to defaults."""
    if db is not None:
        rows = db.execute(select(RiskRule).where(RiskRule.enabled.is_(True))).scalars().all()
        if rows:
            return [
                {
                    "id": r.id,
                    "name": r.name,
                    "severity": r.severity,
                    "points": float(r.points),
                    "config_json": r.config_json or {},
                }
                for r in rows
            ]
    return [r for r in DEFAULT_RISK_RULES if r.get("enabled", True)]


def evaluate_rules(event: dict[str, Any], db: Session | None = None) -> tuple[float, list[RuleMatchResult]]:
    """Evaluate deterministic rules against a single validated transaction event."""
    active_rules = load_active_rules(db)
    matches: list[RuleMatchResult] = []

    amount = float(event["amount"])
    avg_30d = float(event["avg_amount_30d"])
    tx_1h = int(event["tx_count_1h"])
    failed_1h = int(event["failed_attempts_1h"])
    device_is_new = bool(event["device_is_new"])
    device_trust = float(event["device_trust_score"])
    ip_risk = float(event["ip_risk_score"])
    geo_dist = float(event["geo_distance_km"])
    geo_vel = float(event["geo_velocity_kmh"])
    account_age = int(event["account_age_days"])
    is_intl = bool(event["is_international"])

    for rule in active_rules:
        rid = rule["id"]
        cfg = rule.get("config_json", {})
        matched_reason: str | None = None

        if rid == "RULE_VELOCITY_1H":
            min_tx = int(cfg.get("min_tx_count_1h", 5))
            if tx_1h >= min_tx:
                matched_reason = f"1h velocity {tx_1h} >= threshold {min_tx}"

        elif rid == "RULE_FAILED_AUTH_BURST":
            min_fail = int(cfg.get("min_failed_attempts_1h", 3))
            if failed_1h >= min_fail:
                matched_reason = f"Failed attempts {failed_1h} >= threshold {min_fail}"

        elif rid == "RULE_NEW_DEVICE_HIGH_IP":
            min_ip = float(cfg.get("min_ip_risk_score", 0.70))
            if device_is_new and ip_risk >= min_ip:
                matched_reason = f"New device combined with IP risk {ip_risk:.2f} >= {min_ip:.2f}"

        elif rid == "RULE_AMOUNT_SPIKE":
            min_ratio = float(cfg.get("min_ratio", 6.0))
            min_amt = float(cfg.get("min_amount", 15000.0))
            ratio = amount / max(avg_30d, 100.0)
            if ratio >= min_ratio and amount >= min_amt:
                matched_reason = f"Amount {amount:.0f} is {ratio:.1f}x 30d avg ({avg_30d:.0f})"

        elif rid == "RULE_GEO_IMPOSSIBLE":
            min_vel = float(cfg.get("min_velocity_kmh", 900.0))
            min_dist = float(cfg.get("min_distance_km", 500.0))
            if geo_vel >= min_vel and geo_dist >= min_dist:
                matched_reason = (
                    f"Travel speed {geo_vel:.0f} km/h over {geo_dist:.0f} km exceeds physical norm"
                )

        elif rid == "RULE_LOW_DEVICE_TRUST":
            max_trust = float(cfg.get("max_device_trust_score", 0.25))
            if device_trust <= max_trust:
                matched_reason = f"Device trust score {device_trust:.2f} <= {max_trust:.2f}"

        elif rid == "RULE_YOUNG_ACCOUNT_INTL":
            max_age = int(cfg.get("max_account_age_days", 7))
            min_amt = float(cfg.get("min_amount", 20000.0))
            if account_age <= max_age and is_intl and amount >= min_amt:
                matched_reason = (
                    f"Account age {account_age}d with international checkout amount {amount:.0f}"
                )

        if matched_reason is not None:
            matches.append(
                RuleMatchResult(
                    rule_id=rid,
                    rule_name=rule["name"],
                    severity=rule["severity"],
                    points=float(rule["points"]),
                    reason=matched_reason,
                )
            )

    raw_total = sum(m.points for m in matches)
    rule_score = round(min(100.0, raw_total), 2)
    return rule_score, matches
