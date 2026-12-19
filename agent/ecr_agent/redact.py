"""Governance gate: hash asset IDs and drop staff fields before anything leaves the PC in public mode."""
from __future__ import annotations

import hashlib
import hmac
from typing import Any

# keys whose string values are asset identifiers (hashed in public mode)
ID_KEYS = {"rake_id", "coach_id", "wheelset_id", "link_id", "loco_id", "occupant"}
# keys that must never leave in public mode
STAFF_KEYS = {"staff", "staff_name", "employee_id", "supervisor", "jei", "sse"}
PLACEHOLDER_SALTS = {"", "GENERATE_LOCALLY", "CHANGE_ME"}


class GovernanceError(RuntimeError):
    pass


def hash_id(value: str, salt: str) -> str:
    """Stable salted pseudonym, 10 hex chars, prefixed so it is obvious it is a hash."""
    if salt in PLACEHOLDER_SALTS:
        raise GovernanceError("ECR_REDACTION_SALT is not set; run 'init' to generate one")
    return "h_" + hmac.new(salt.encode(), value.encode(), hashlib.sha256).hexdigest()[:10]


def _scrub(obj: Any, salt: str, ids: list[str]) -> Any:
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if k in STAFF_KEYS:
                continue
            if k in ID_KEYS and isinstance(v, str):
                out[k] = hash_id(v, salt)
            else:
                out[k] = _scrub(v, salt, ids)
        return out
    if isinstance(obj, list):
        return [_scrub(v, salt, ids) for v in obj]
    if isinstance(obj, str):
        for rid in ids:  # raw IDs also appear inside free text (ids, targets, action text)
            if rid in obj:
                obj = obj.replace(rid, hash_id(rid, salt))
        return obj
    return obj


def redact(obj: Any, salt: str, known_ids: set[str] | None = None) -> Any:
    """Return a deep copy with IDs hashed (also inside free text) and staff keys removed."""
    ids = sorted(collect_ids(obj) | (known_ids or set()), key=len, reverse=True)
    return _scrub(obj, salt, ids)


def collect_ids(obj: Any) -> set[str]:
    """All raw identifier values found under ID_KEYS."""
    found: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ID_KEYS and isinstance(v, str):
                found.add(v)
            else:
                found |= collect_ids(v)
    elif isinstance(obj, list):
        for v in obj:
            found |= collect_ids(v)
    return found


def assert_public_safe(payload: Any, raw_ids: set[str]) -> None:
    """Refuse to send if any raw ID, unhashed ID field, or staff key is still present."""
    text = repr(payload)
    for rid in raw_ids:
        if rid and rid in text:
            raise GovernanceError("raw asset ID found in public payload")
    stack = [payload]
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            for k, v in cur.items():
                if k in STAFF_KEYS:
                    raise GovernanceError(f"staff field '{k}' present in public payload")
                if k in ID_KEYS and isinstance(v, str) and not v.startswith("h_"):
                    raise GovernanceError(f"field '{k}' is not hashed")
                stack.append(v)
        elif isinstance(cur, list):
            stack.extend(cur)
