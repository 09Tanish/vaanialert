"""HTTP hardening: per-IP rate limiting for costly endpoints and standard security headers."""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import get_settings

# POST endpoints that write data, call AI/STT providers or spawn TTS processes.
LIMITED_PREFIXES = ("/api/reports", "/api/tts", "/api/demo/reset")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "microphone=(self), geolocation=(self), camera=()",
}


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window: float = 60.0) -> tuple[bool, int]:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False, int(window - (now - q[0])) + 1
            q.append(now)
            if len(self._hits) > 10_000:  # bound memory on a public server
                for k in [k for k, v in self._hits.items() if not v][:5_000]:
                    del self._hits[k]
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


class SecurityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        limit = get_settings().rate_limit_per_minute
        if limit > 0 and request.method == "POST" and request.url.path.startswith(LIMITED_PREFIXES):
            # Behind a reverse proxy, run uvicorn with --proxy-headers so client.host is the real client IP.
            ip = request.client.host if request.client else "unknown"
            ok, retry = limiter.allow(ip, limit)
            if not ok:
                resp: Response = JSONResponse(
                    {"detail": "Too many requests. Please wait a moment and try again."},
                    status_code=429, headers={"Retry-After": str(retry)},
                )
                resp.headers.update(SECURITY_HEADERS)
                return resp
        response = await call_next(request)
        response.headers.update(SECURITY_HEADERS)
        return response
