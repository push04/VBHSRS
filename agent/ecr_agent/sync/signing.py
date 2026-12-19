"""HMAC-SHA256 over "{timestamp}.{raw_body}" (same scheme verified in api/ecr/_lib/auth.js)."""
from __future__ import annotations

import hashlib
import hmac
import time


def sign(secret: str, body: bytes, ts: int | None = None) -> tuple[str, str]:
    ts_s = str(ts if ts is not None else int(time.time()))
    mac = hmac.new(secret.encode(), ts_s.encode() + b"." + body, hashlib.sha256).hexdigest()
    return ts_s, "sha256=" + mac


def verify(secret: str, body: bytes, ts: str, sig: str, now: int | None = None, skew: int = 300) -> bool:
    try:
        if abs((now if now is not None else int(time.time())) - int(ts)) > skew:
            return False
    except ValueError:
        return False
    _, expected = sign(secret, body, int(ts))
    return hmac.compare_digest(expected, sig)
