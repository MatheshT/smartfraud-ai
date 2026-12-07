"""Controlled local load test for SmartFraud AI risk scoring API.

Run against a running local FastAPI server:
    python tests/load_test.py --base-url http://127.0.0.1:8000 --requests 100 --concurrency 5

Reports genuinely measured latency percentiles and throughput. Never fabricates results.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time
import uuid
from datetime import UTC, datetime

import httpx


async def run_load_test(base_url: str, total_requests: int, concurrency: int) -> dict:
    async with httpx.AsyncClient(base_url=base_url, timeout=30.0) as client:
        login_resp = await client.post(
            "/api/v1/auth/login",
            json={
                "email": "analyst.mer1@smartfraud.ai",
                "password": "SmartFraud!Demo2026",
            },
        )
        login_resp.raise_for_status()
        token = login_resp.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        sem = asyncio.Semaphore(concurrency)
        latencies_ms: list[float] = []
        status_counts: dict[int, int] = {}

        async def send_one(idx: int) -> None:
            payload = {
                "external_tx_id": f"SYN-LOAD-{uuid.uuid4().hex[:10]}-{idx}",
                "merchant_id": "mer_nova_retail",
                "amount": 1850.0 + (idx % 10) * 1500.0,
                "currency": "INR",
                "event_timestamp": datetime.now(UTC).isoformat(),
                "payment_method_category": "upi",
                "merchant_category": "ecommerce_retail",
                "is_international": False,
                "device_id_hash": f"dev_load_{idx % 5}",
                "device_trust_score": 0.85 if idx % 4 != 0 else 0.20,
                "device_is_new": idx % 4 == 0,
                "ip_risk_score": 0.12 if idx % 4 != 0 else 0.86,
                "geo_distance_km": 12.0,
                "geo_velocity_kmh": 15.0,
                "tx_count_1h": 1 if idx % 4 != 0 else 6,
                "tx_count_24h": 2,
                "amount_sum_24h": 3500.0,
                "avg_amount_30d": 2000.0,
                "account_age_days": 180,
                "failed_attempts_1h": 0 if idx % 4 != 0 else 3,
                "is_synthetic": True,
                "scenario_tag": "load_test_synthetic",
            }
            async with sem:
                t0 = time.perf_counter()
                resp = await client.post(
                    "/api/v1/transactions/analyze", json=payload, headers=headers
                )
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                latencies_ms.append(elapsed_ms)
                status_counts[resp.status_code] = status_counts.get(resp.status_code, 0) + 1

        wall_start = time.perf_counter()
        await asyncio.gather(*(send_one(i) for i in range(total_requests)))
        wall_seconds = time.perf_counter() - wall_start

        sorted_lat = sorted(latencies_ms)
        p50 = sorted_lat[int(0.50 * (len(sorted_lat) - 1))]
        p95 = sorted_lat[int(0.95 * (len(sorted_lat) - 1))]
        p99 = sorted_lat[int(0.99 * (len(sorted_lat) - 1))]

        return {
            "base_url": base_url,
            "total_requests": total_requests,
            "concurrency": concurrency,
            "wall_seconds": round(wall_seconds, 3),
            "throughput_rps": round(total_requests / max(wall_seconds, 1e-6), 2),
            "status_counts": status_counts,
            "latency_ms": {
                "min": round(min(sorted_lat), 2),
                "mean": round(statistics.mean(sorted_lat), 2),
                "p50": round(p50, 2),
                "p95": round(p95, 2),
                "p99": round(p99, 2),
                "max": round(max(sorted_lat), 2),
            },
        }


def main() -> None:
    parser = argparse.ArgumentParser(description="Controlled local load test for SmartFraud AI.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--requests", type=int, default=60)
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()
    summary = asyncio.run(run_load_test(args.base_url, args.requests, args.concurrency))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
