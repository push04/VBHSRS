"""python -m ecr_agent <doctor|init|run|export|serve>"""
from __future__ import annotations

import argparse
import json
import secrets
import sys
import time
from pathlib import Path

from . import __version__, config
from .providers import simulated
from .redact import collect_ids, redact
from .sync import client
from .sync.queue import Queue

ENV = config.ROOT / ".env"


def cmd_init(_a) -> int:
    """Create .env from the example and generate the ingest secret and redaction salt locally."""
    if not ENV.exists():
        ENV.write_text((config.ROOT / ".env.example").read_text(encoding="utf-8"), encoding="utf-8")
    txt = ENV.read_text(encoding="utf-8")
    for key, ph in (("ECR_INGEST_SECRET", "CHANGE_ME_32+_RANDOM_BYTES"), ("ECR_REDACTION_SALT", "GENERATE_LOCALLY")):
        if ph in txt:
            txt = txt.replace(f"{key}={ph}", f"{key}={secrets.token_hex(32)}")
    ENV.write_text(txt, encoding="utf-8")
    print(f"Wrote {ENV} (secret and salt generated; they are not printed). Set the same ECR_INGEST_SECRET in Vercel env vars.")
    return 0


def cmd_doctor(_a) -> int:
    st = config.settings()
    checks = [("python >= 3.11", sys.version_info >= (3, 11)), (".env present", ENV.exists()),
              ("ingest secret set (>=32 chars)", len(st.secret) >= 32 and "CHANGE_ME" not in st.secret),
              ("redaction salt set", st.salt not in ("", "GENERATE_LOCALLY")),
              ("real data disabled", not st.allow_real_data), ("mode simulated", st.mode == "simulated")]
    for sch in ("network", "mech", "depot"):
        try:
            client.validate(simulated.snapshots()[sch]); checks.append((f"{sch} snapshot validates", True))
        except Exception as e:  # noqa: BLE001
            checks.append((f"{sch} snapshot validates ({str(e)[:60]})", False))
    ok = True
    for name, good in checks:
        print(("PASS  " if good else "FAIL  ") + name); ok &= good
    print("DOCTOR " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


def build(st: config.Settings) -> tuple[dict[str, dict], set[str]]:
    snaps = simulated.snapshots(public_safe=st.public_safe, agent_id=st.agent_id)
    raw = set().union(*(collect_ids(s) for s in snaps.values()))
    if st.public_safe:
        snaps = {k: redact(v, st.salt, raw) for k, v in snaps.items()}
    return snaps, raw


def cmd_run(a) -> int:
    st = config.settings()
    q = Queue(config.ROOT / "cache" / "queue.db")
    n = 0
    while True:
        snaps, raw = build(st)
        res = {k: client.send(st, v, q, raw) for k, v in snaps.items()}
        flushed = client.flush(st, q)
        print(time.strftime("%H:%M:%S"), res, f"queue={q.size()} flushed={flushed}", flush=True)
        n += 1
        if a.once or (a.cycles and n >= a.cycles):
            return 0 if all(v == "sent" for v in res.values()) else 2
        time.sleep(st.cycle_seconds)


def cmd_export(a) -> int:
    """Write demo JSON for the dashboard fallback (redacted like a real push)."""
    st = config.settings()
    st = config.Settings(**{**st.__dict__, "salt": st.salt or "demo-salt"})
    snaps, _ = build(st)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for k, v in snaps.items():
        (out / f"demo_{k}.json").write_text(json.dumps(v, indent=1), encoding="utf-8")
    print(f"wrote demo_*.json to {out}")
    return 0


def cmd_depot(a) -> int:
    """Benchmark the depot planner against FIFO on seeded instances (paired bootstrap interval)."""
    from .depot import benchmark
    df = benchmark.run(a.n, a.rakes, a.tight)
    print(df.drop(columns=[c for c in df if c.endswith("_valid")]).describe().loc[["mean", "max"]].round(1).to_string())
    for base in ("fifo", "edf"):
        print(base, benchmark.summarise(df, base))
    if a.csv:
        df.to_csv(a.csv, index=False)
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="ecr_agent", description=f"ECR-OPT agent {__version__} (unofficial research prototype)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init").set_defaults(fn=cmd_init)
    sub.add_parser("doctor").set_defaults(fn=cmd_doctor)
    r = sub.add_parser("run"); r.add_argument("--once", action="store_true"); r.add_argument("--cycles", type=int, default=0); r.set_defaults(fn=cmd_run)
    e = sub.add_parser("export"); e.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data")); e.set_defaults(fn=cmd_export)
    d = sub.add_parser("depot"); d.add_argument("--n", type=int, default=50); d.add_argument("--rakes", type=int, default=10)
    d.add_argument("--tight", type=float, default=0.6); d.add_argument("--csv"); d.set_defaults(fn=cmd_depot)
    a = p.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    raise SystemExit(main())
