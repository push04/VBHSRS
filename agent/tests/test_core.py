import json
from datetime import UTC, date, datetime

import pytest

from ecr_agent import config
from ecr_agent.mech.periodicity import due_date, next_schedule
from ecr_agent.providers import simulated
from ecr_agent.redact import GovernanceError, assert_public_safe, collect_ids, redact
from ecr_agent.sync import client
from ecr_agent.sync.queue import Queue
from ecr_agent.sync.signing import sign, verify

SALT = "unit-test-salt"
NOW = datetime(2026, 12, 19, 6, 0, tzinfo=UTC)


def snaps():
    return simulated.snapshots(now=NOW, seed=3)


def test_snapshots_validate_against_contracts():
    for s in snaps().values():
        client.validate(s)


def test_deterministic_for_seed():
    a, b = snaps(), snaps()
    assert a["mech"]["rakes"] == b["mech"]["rakes"] and a["network"]["trains"] == b["network"]["trains"]


def test_redaction_leaves_no_raw_ids():
    s = snaps()
    raw = set().union(*(collect_ids(v) for v in s.values()))
    assert raw  # synthetic ids exist
    red = {k: redact(v, SALT, raw) for k, v in s.items()}
    text = json.dumps(red)
    for r in raw:
        assert r not in text
    for v in red.values():
        assert_public_safe(v, raw)


def test_gate_blocks_unhashed_and_staff():
    s = snaps()["mech"]
    raw = collect_ids(s)
    with pytest.raises(GovernanceError):
        assert_public_safe(s, raw)
    red = redact(s, SALT, raw)
    red["staff_name"] = "x"
    with pytest.raises(GovernanceError):
        assert_public_safe(red, raw)


def test_redact_needs_real_salt():
    with pytest.raises(GovernanceError):
        redact({"rake_id": "A"}, "GENERATE_LOCALLY")


def test_real_data_blocked_by_default(tmp_path):
    st = config.Settings("simulated", "http://127.0.0.1:1", "x" * 40, "a", 30, False, SALT)
    s = snaps()["mech"]; s["public_safe"] = False
    with pytest.raises(GovernanceError):
        client.send(st, s, Queue(tmp_path / "q.db"))


def test_signing_roundtrip_tamper_skew():
    body = b'{"a":1}'
    ts, sig = sign("k" * 40, body, 1000)
    assert verify("k" * 40, body, ts, sig, now=1100)
    assert not verify("k" * 40, b'{"a":2}', ts, sig, now=1100)
    assert not verify("k" * 40, body, ts, sig, now=2000)
    assert not verify("z" * 40, body, ts, sig, now=1100)


def test_offline_send_queues(tmp_path):
    st = config.Settings("simulated", "http://127.0.0.1:1", "x" * 40, "a", 30, False, SALT)
    s = redact(snaps()["network"], SALT)
    q = Queue(tmp_path / "q.db")
    assert client.send(st, s, q) == "queued" and q.size() == 1


def test_periodicity_from_config_and_months_clamp():
    per = config.load_yaml("periodicity.yaml")
    assert due_date(date(2026, 1, 31), {"months": 1}) == date(2026, 2, 28)
    ns = next_schedule("ICF", {"A": date(2026, 10, 1), "B": date(2026, 11, 1)}, date(2026, 12, 19), per)
    assert ns["type"] == "A" and ns["overdue_days"] == 49
    assert next_schedule("VB", {}, date(2026, 12, 19), per) is None


def test_null_wheel_limits_means_no_forecast():
    m = snaps()["mech"]
    assert m["wheels"]["limits_available"] is False and m["wheels"]["forecast"] == []
    assert m["wheels"]["model_status"] == "unvalidated"
