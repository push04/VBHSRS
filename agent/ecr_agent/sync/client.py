"""Push signed snapshots. No retry on 4xx except 429; queue on failure."""
from __future__ import annotations

import json
import urllib.error
import urllib.request

from tenacity import retry, retry_if_result, stop_after_attempt, wait_fixed

from .. import config
from ..redact import GovernanceError, assert_public_safe
from .queue import Queue
from .signing import sign


def validate(snapshot: dict) -> None:
    """Validate against the JSON Schema for its type; raises jsonschema.ValidationError."""
    import jsonschema
    schema = json.loads((config.CONTRACTS_DIR / f"{snapshot['snapshot_type']}.schema.json").read_text(encoding="utf-8"))
    jsonschema.validate(snapshot, schema)


def encode(snapshot: dict) -> bytes:
    return json.dumps(snapshot, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _transient(res: tuple[int, str]) -> bool:
    return res[0] == 0 or res[0] >= 500   # network error or server error; never retry other 4xx (429 is queued by send())


@retry(retry=retry_if_result(_transient), stop=stop_after_attempt(3), wait=wait_fixed(0.3), retry_error_callback=lambda rs: rs.outcome.result())
def post(api_url: str, secret: str, agent_id: str, snapshot: dict, timeout: float = 10) -> tuple[int, str]:
    body = encode(snapshot)
    ts, sig = sign(secret, body)
    req = urllib.request.Request(
        f"{api_url}/ingest?type={snapshot['snapshot_type']}", data=body, method="POST",
        headers={"Content-Type": "application/json", "X-ECR-Timestamp": ts, "X-ECR-Signature": sig,
                 "X-ECR-Agent": agent_id, "Idempotency-Key": snapshot["snapshot_id"]})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")[:300]
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")[:300]
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return 0, str(e)


def send(st: config.Settings, snapshot: dict, queue: Queue, raw_ids: set[str] | None = None) -> str:
    """Validate, enforce the governance gate, then post. Returns 'sent', 'queued' or 'rejected:<code>'."""
    validate(snapshot)
    if snapshot["public_safe"]:
        assert_public_safe(snapshot, raw_ids or set())
    elif not st.allow_real_data:
        raise GovernanceError("non-public payload blocked: ECR_ALLOW_REAL_DATA is false")
    code, _ = post(st.api_url, st.secret, st.agent_id, snapshot)
    if 200 <= code < 300:
        return "sent"
    if code == 429 or code == 0 or code >= 500:
        queue.put(snapshot["snapshot_type"], snapshot["snapshot_id"], encode(snapshot))
        return "queued"
    return f"rejected:{code}"


def flush(st: config.Settings, queue: Queue) -> int:
    """Retry queued snapshots in order; stops at the first failure. Returns number sent."""
    n = 0
    for qid, stype, _key, body in queue.pending():
        snap = json.loads(body)
        code, _ = post(st.api_url, st.secret, st.agent_id, snap)
        if 200 <= code < 300 or (400 <= code < 500 and code != 429):
            queue.done(qid)
            n += 1 if code < 300 else 0
        else:
            break
    return n
