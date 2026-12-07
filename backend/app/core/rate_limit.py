"""Sliding-window rate limiter supporting in-memory and optional Redis storage."""

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Thread-safe bounded in-memory sliding-window rate limiter with optional Redis backend."""

    def __init__(self, max_buckets: int = 5000) -> None:
        self._lock = threading.Lock()
        self._max_buckets = max(16, max_buckets)
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._bucket_expires_at: dict[str, float] = {}
        self._checks = 0
        self._redis_client = None
        settings = get_settings()
        if settings.redis_url:
            try:
                import redis

                self._redis_client = redis.Redis.from_url(
                    settings.redis_url, socket_connect_timeout=1, decode_responses=True
                )
            except Exception:
                self._redis_client = None

    def _prune_stale_locked(self, now: float, *, reserve: int = 0) -> None:
        expired_keys = [k for k, exp in self._bucket_expires_at.items() if exp <= now]
        for k in expired_keys:
            self._buckets.pop(k, None)
            self._bucket_expires_at.pop(k, None)

        overflow = len(self._buckets) + reserve - self._max_buckets
        if overflow > 0:
            oldest_keys = sorted(
                self._bucket_expires_at.items(),
                key=lambda item: item[1],
            )[:overflow]
            for k, _ in oldest_keys:
                self._buckets.pop(k, None)
                self._bucket_expires_at.pop(k, None)

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        """Raise HTTP 429 if request count exceeds limit within window."""
        now = time.time()
        if self._redis_client is not None:
            try:
                redis_key = f"ratelimit:{key}"
                pipe = self._redis_client.pipeline()
                pipe.zremrangebyscore(redis_key, 0, now - window_seconds)
                pipe.zadd(redis_key, {f"{now}:{time.monotonic_ns()}": now})
                pipe.zcard(redis_key)
                pipe.expire(redis_key, window_seconds + 1)
                _, _, count, _ = pipe.execute()
                if int(count) > limit:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Rate limit exceeded. Please retry shortly.",
                        headers={"Retry-After": str(window_seconds)},
                    )
                return
            except HTTPException:
                raise
            except Exception:
                # Fall back safely to local memory window if Redis is unavailable
                pass

        with self._lock:
            self._checks += 1
            reserve = 1 if key not in self._buckets else 0
            if self._checks % 256 == 0 or (len(self._buckets) + reserve) > self._max_buckets:
                self._prune_stale_locked(now, reserve=reserve)

            bucket = self._buckets[key]
            cutoff = now - window_seconds
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            self._bucket_expires_at[key] = now + window_seconds
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please retry shortly.",
                    headers={"Retry-After": str(window_seconds)},
                )
            bucket.append(now)

    def bucket_count(self) -> int:
        """Return active in-memory bucket count (for diagnostics and tests)."""
        with self._lock:
            return len(self._buckets)

    def reset(self) -> None:
        """Clear local buckets (useful in test fixtures)."""
        with self._lock:
            self._buckets.clear()
            self._bucket_expires_at.clear()
            self._checks = 0


rate_limiter = SlidingWindowRateLimiter()


def client_ip_from_request(request: Request) -> str:
    """Extract client IP safely, honoring proxy headers only when configured."""
    if get_settings().trusted_proxy_headers:
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            first_hop = forwarded_for.split(",")[0].strip()
            if first_hop:
                return first_hop
        real_ip = request.headers.get("X-Real-IP")
        if real_ip and real_ip.strip():
            return real_ip.strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"
