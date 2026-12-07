"""Fraud analytics aggregation strictly computed from persisted database records."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime

from sqlalchemy import case, func, not_, select
from sqlalchemy.orm import Session

from app.api.deps import resolve_merchant_scope
from app.db.models import Alert, Case, RiskAssessment, Transaction, User
from app.schemas.analytics import (
    AnalyticsOverviewOut,
    CaseResolutionStats,
    ChannelBreakdownItem,
    DecisionDistributionItem,
    RiskDistributionItem,
    TimeTrendPoint,
    TopTriggeredRuleItem,
)


def compute_analytics_overview(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> AnalyticsOverviewOut:
    """Aggregate live metrics via SQL projections without loading full ORM/JSON rows."""
    scoped_merchant = resolve_merchant_scope(actor, merchant_id)

    tx_filters = []
    alert_filters = []
    case_filters = []

    if scoped_merchant is not None:
        tx_filters.append(Transaction.merchant_id == scoped_merchant)
        alert_filters.append(Alert.merchant_id == scoped_merchant)
        case_filters.append(Case.merchant_id == scoped_merchant)
    if date_from is not None:
        tx_filters.append(Transaction.event_timestamp >= date_from)
        alert_filters.append(Alert.created_at >= date_from)
        case_filters.append(Case.created_at >= date_from)
    if date_to is not None:
        tx_filters.append(Transaction.event_timestamp <= date_to)
        alert_filters.append(Alert.created_at <= date_to)
        case_filters.append(Case.created_at <= date_to)

    summary_stmt = (
        select(
            func.count(Transaction.id),
            func.coalesce(func.sum(case((Transaction.is_synthetic.is_(True), 1), else_=0)), 0),
            func.coalesce(func.sum(case((RiskAssessment.decision == "flag", 1), else_=0)), 0),
            func.coalesce(func.sum(case((RiskAssessment.decision == "review", 1), else_=0)), 0),
            func.coalesce(func.sum(case((RiskAssessment.decision == "allow", 1), else_=0)), 0),
            func.coalesce(func.avg(RiskAssessment.risk_score), 0.0),
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.coalesce(
                func.sum(case((RiskAssessment.decision == "flag", Transaction.amount), else_=0.0)),
                0.0,
            ),
            func.coalesce(func.sum(case((Transaction.is_international.is_(True), 1), else_=0)), 0),
        )
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
        .where(*tx_filters)
    )
    summary = db.execute(summary_stmt).one()
    total_tx = int(summary[0] or 0)
    synthetic_tx = int(summary[1] or 0)
    flagged = int(summary[2] or 0)
    review = int(summary[3] or 0)
    allowed = int(summary[4] or 0)
    avg_score = round(float(summary[5] or 0.0), 2) if total_tx > 0 else 0.0
    total_amt = round(float(summary[6] or 0.0), 2)
    flagged_amt = round(float(summary[7] or 0.0), 2)
    intl_tx = int(summary[8] or 0)

    risk_counts = {"low": 0, "medium": 0, "high": 0, "critical": 0}
    risk_rows = db.execute(
        select(RiskAssessment.risk_level, func.count(RiskAssessment.id))
        .join(Transaction, Transaction.id == RiskAssessment.transaction_id)
        .where(*tx_filters)
        .group_by(RiskAssessment.risk_level)
    ).all()
    for level, cnt in risk_rows:
        risk_counts[str(level)] = int(cnt)

    decision_counts = {"allow": allowed, "review": review, "flag": flagged}

    open_alerts = int(
        db.execute(
            select(func.count(Alert.id)).where(
                Alert.status.in_(("open", "acknowledged")),
                *alert_filters,
            )
        ).scalar_one()
        or 0
    )

    case_row = db.execute(
        select(
            func.count(Case.id),
            func.coalesce(func.sum(case((Case.status == "resolved_fraud", 1), else_=0)), 0),
            func.coalesce(
                func.sum(case((Case.status == "resolved_false_positive", 1), else_=0)), 0
            ),
            func.coalesce(
                func.sum(case((not_(Case.status.startswith("resolved_")), 1), else_=0)), 0
            ),
        ).where(*case_filters)
    ).one()
    total_cases = int(case_row[0] or 0)
    res_fraud = int(case_row[1] or 0)
    res_fp = int(case_row[2] or 0)
    open_active = int(case_row[3] or 0)
    resolved_total = res_fraud + res_fp
    fp_rate = round(res_fp / resolved_total, 4) if resolved_total > 0 else None

    # Payment channel risk breakdown via grouped SQL
    channel_rows = db.execute(
        select(
            Transaction.payment_method_category,
            func.count(Transaction.id),
            func.coalesce(func.sum(case((RiskAssessment.decision == "flag", 1), else_=0)), 0),
            func.coalesce(func.sum(case((RiskAssessment.decision == "review", 1), else_=0)), 0),
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.coalesce(func.avg(RiskAssessment.risk_score), 0.0),
        )
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
        .where(*tx_filters)
        .group_by(Transaction.payment_method_category)
        .order_by(func.count(Transaction.id).desc())
    ).all()
    channel_breakdown = [
        ChannelBreakdownItem(
            payment_method=str(pm),
            total=int(c_total or 0),
            flagged=int(c_flag or 0),
            review=int(c_rev or 0),
            total_amount=round(float(c_amt or 0.0), 2),
            avg_risk_score=round(float(c_avg or 0.0), 2),
        )
        for pm, c_total, c_flag, c_rev, c_amt, c_avg in channel_rows
    ]

    # Top deterministic rule hits (query only rows that actually fired a rule)
    rule_agg: dict[str, dict[str, object]] = {}
    rule_stmt = (
        select(RiskAssessment.rule_matches_json)
        .join(Transaction, Transaction.id == RiskAssessment.transaction_id)
        .where(RiskAssessment.rule_score > 0, *tx_filters)
    )
    for matches in db.execute(rule_stmt).scalars().yield_per(500):
        for match in matches or []:
            rid = str(match.get("rule_id") or "")
            if not rid:
                continue
            bucket = rule_agg.setdefault(
                rid,
                {
                    "rule_id": rid,
                    "rule_name": str(match.get("rule_name") or rid),
                    "severity": str(match.get("severity") or "medium"),
                    "hits": 0,
                    "total_points": 0.0,
                },
            )
            bucket["hits"] = int(bucket["hits"]) + 1  # type: ignore[arg-type]
            bucket["total_points"] = float(bucket["total_points"]) + float(match.get("points") or 0.0)  # type: ignore[arg-type]

    top_rules = [
        TopTriggeredRuleItem(
            rule_id=str(item["rule_id"]),
            rule_name=str(item["rule_name"]),
            severity=str(item["severity"]),
            hits=int(item["hits"]),  # type: ignore[arg-type]
            total_points=round(float(item["total_points"]), 1),  # type: ignore[arg-type]
        )
        for item in sorted(
            rule_agg.values(),
            key=lambda x: (int(x["hits"]), float(x["total_points"])),  # type: ignore[arg-type]
            reverse=True,
        )[:6]
    ]

    # Stream only lightweight scalar columns (avoid loading JSON explanations/rules)
    bucket_agg: dict[str, list[float | int]] = defaultdict(lambda: [0, 0, 0, 0.0])
    latencies: list[float] = []
    trend_stmt = (
        select(
            Transaction.event_timestamp,
            RiskAssessment.decision,
            RiskAssessment.risk_score,
            RiskAssessment.scoring_latency_ms,
        )
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
        .where(*tx_filters)
    )
    for event_ts, decision_val, risk_score_val, latency_val in db.execute(trend_stmt).yield_per(1000):
        day_key = event_ts.strftime("%Y-%m-%d")
        bucket = bucket_agg[day_key]
        bucket[0] += 1
        if decision_val == "flag":
            bucket[1] += 1
        elif decision_val == "review":
            bucket[2] += 1
        bucket[3] += float(risk_score_val)
        if latency_val is not None and latency_val > 0:
            latencies.append(float(latency_val))

    latencies.sort()
    p50_ms = round(latencies[len(latencies) // 2], 2) if latencies else 0.0
    p95_idx = min(len(latencies) - 1, int(0.95 * (len(latencies) - 1))) if latencies else 0
    p95_ms = round(latencies[p95_idx], 2) if latencies else 0.0

    trends: list[TimeTrendPoint] = []
    for day_key in sorted(bucket_agg.keys())[-14:]:
        b_total, b_flag, b_rev, score_sum = bucket_agg[day_key]
        b_total_int = int(b_total)
        b_avg = round(float(score_sum) / b_total_int, 2) if b_total_int else 0.0
        trends.append(
            TimeTrendPoint(
                bucket=day_key,
                total=b_total_int,
                flagged=int(b_flag),
                review=int(b_rev),
                avg_risk_score=b_avg,
            )
        )

    return AnalyticsOverviewOut(
        merchant_scope=scoped_merchant,
        total_transactions=total_tx,
        synthetic_transactions=synthetic_tx,
        flagged_transactions=flagged,
        review_transactions=review,
        allowed_transactions=allowed,
        open_alerts=open_alerts,
        avg_risk_score=avg_score,
        total_amount_analyzed=total_amt,
        flagged_volume_at_risk=flagged_amt,
        international_transactions=intl_tx,
        scoring_latency_p50_ms=p50_ms,
        scoring_latency_p95_ms=p95_ms,
        risk_distribution=[
            RiskDistributionItem(risk_level=k, count=v) for k, v in risk_counts.items()
        ],
        decision_distribution=[
            DecisionDistributionItem(decision=k, count=v) for k, v in decision_counts.items()
        ],
        payment_method_breakdown=channel_breakdown,
        top_triggered_rules=top_rules,
        time_trends=trends,
        case_review_outcomes=CaseResolutionStats(
            total_cases=total_cases,
            open_or_active=open_active,
            resolved_fraud=res_fraud,
            resolved_false_positive=res_fp,
            false_positive_rate_in_reviewed=fp_rate,
        ),
    )
