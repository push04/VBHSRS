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
    """Write simulated TEST fixtures (never shown on the dashboard)."""
    st = config.settings()
    st = config.Settings(**{**st.__dict__, "salt": st.salt or "demo-salt"})
    snaps, _ = build(st)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for k, v in snaps.items():
        (out / f"sim_{k}.json").write_text(json.dumps(v, indent=1), encoding="utf-8")
    print(f"wrote simulated test fixtures sim_*.json to {out}")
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


def cmd_data(a) -> int:
    """Generate the large synthetic dataset (parquet) under agent/data/synthetic."""
    from datetime import date

    from .data import synth
    card = synth.generate(Path(a.out), a.rakes, a.years, a.seed, date(2023, 1, 1), a.fmt)
    print(json.dumps(card["tables"], indent=1))
    return 0


def cmd_backtest(a) -> int:
    import json as _j

    from .data import backtest
    print(_j.dumps(backtest.run_all(Path(a.data)), indent=1))
    return 0


def cmd_real(a) -> int:
    """Analyse the downloaded real open data (Dutch delays/disruptions, FRA causes). Not Indian data."""
    from .data import real
    r = Path(a.dir)
    print(real.ATTRIBUTION)
    pq = r / "processed" / "rdt_station_hour.parquet"
    if pq.exists():
        print(json.dumps(real.delay_forecast_real(pq), indent=1))
    real.disruption_shapes(r).to_csv(config.ROOT.parent / "docs" / "real_disruption_shapes.csv", index=False)
    real.fra_mechanical_causes(r / "fra" / "form54.csv").to_csv(config.ROOT.parent / "docs" / "real_fra_mech_causes.csv", index=False)
    print("wrote docs/real_disruption_shapes.csv and docs/real_fra_mech_causes.csv")
    return 0


def cmd_realbase(a) -> int:
    """Build ecr/data/real_base.json (public datameet timetable, stations and route chords)."""
    from .real import base
    out = Path(a.out)
    data = base.build(Path(a.dir))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size // 1024} KB): {len(data['stations'])} stations, {len(data['routes'])} route chords, {data['totals']['ecr_trains']} ECR-zone trains")
    _reterrain()
    return 0


def cmd_import_failures(a) -> int:
    """Summarise a real failures export locally. Writes ecr/data/imported_summary.json (git-ignored, local only)."""
    from .imports import failures
    st = config.settings()
    summary = failures.run(Path(a.file), st.salt)
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, indent=1), encoding="utf-8")
    c = summary["cleaning"]
    print(f"read {c['rows_read']}, accepted {c['accepted']}, rejected {c['rejected_bad_time'] + c['rejected_bad_minutes'] + c['rejected_duplicates']}, unmapped causes {summary['unmapped_events']}")
    print(f"wrote {out}. Open http://localhost:3000/ecr/#imp (local only; this file is git-ignored).")
    return 0


def cmd_import_template(a) -> int:
    from .imports import depots, failures, wheels
    mod = {"failures": failures, "depot": depots, "wheels": wheels}
    for k in (["failures", "depot", "wheels"] if a.kind == "all" else [a.kind]):
        p = Path(a.out_dir) / f"{k}_template.csv"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(mod[k].template(), encoding="utf-8")
        print(f"wrote {p}")
    return 0


def _import_other(a, kind: str) -> int:
    from .imports import depots, wheels
    st = config.settings()
    summary = (depots.run(Path(a.file), st.salt) if kind == "depot" else wheels.run(Path(a.file), st.salt))
    out = Path(a.out_dir) / f"imported_{kind}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, indent=1, default=str), encoding="utf-8")
    c = summary["cleaning"]
    print(f"read {c['rows_read']}, accepted {c['accepted']}. wrote {out} (git-ignored, local only). Open http://localhost:3000/ecr/#imp")
    return 0


def cmd_import_depot(a) -> int:
    return _import_other(a, "depot")


def cmd_import_wheels(a) -> int:
    return _import_other(a, "wheels")


def cmd_fogcheck(a) -> int:
    """Observed fog climatology (METAR) and check of the fog heuristic against it -> ecr/data/real_fog.json."""
    from .real import fogcheck
    fogcheck.main(Path(a.dir), Path(a.out))
    return 0


def cmd_fogmodel(a) -> int:
    """Fit the fog probability model on real METAR + ERA5 data -> ecr/data/fog_model.json."""
    from .real import fogmodel
    fogmodel.main(Path(a.dir), Path(a.out))
    return 0


def cmd_india(a) -> int:
    """Analyse the real Indian delay dataset (RSTGCN, Sep 2024) -> ecr/data/real_india.json (aggregates only)."""
    from .real import india
    india.main(Path(a.dir), Path(a.out))
    _reterrain()
    return 0


def _reterrain(a=None) -> None:
    """Re-apply cached elevation after realbase/india rewrite their files (no network if cache is complete)."""
    from .real import terrain
    root = config.ROOT.parent / "ecr" / "data"
    cache = config.ROOT / "data" / "real" / "elevation.json"
    if cache.exists() and (root / "real_base.json").exists() and (root / "real_india.json").exists():
        terrain.run(root / "real_base.json", root / "real_india.json", cache)


def cmd_hfdelays(a) -> int:
    """Summarise the Hugging Face year of delays (local raw files) -> ecr/data/real_hf.json (aggregates only)."""
    from .real import hfdelays
    r = hfdelays.run(Path(a.dir), Path(a.out))
    print(f"{r['rows_all']} rows, {r['rows_ecr']} at ECR stations -> {a.out}")
    return 0


def cmd_congestion(a) -> int:
    """Congestion, bottleneck, recovery and forecast analysis on the local year of delays -> ecr/data/real_congestion.json."""
    from .real import congestion
    r = congestion.run(Path(a.dir), Path(a.out))
    print(r["density_effect"]["density_and_incoming_delay"], r["forecast"])
    return 0


def cmd_accidents(a) -> int:
    """Notable Bihar/Jharkhand accidents from Wikipedia (CC BY-SA) -> ecr/data/real_accidents.json."""
    from .real import accidents
    d = accidents.run(Path(a.out))
    print(f"{d['n']} accidents written to {a.out}")
    return 0


def cmd_terrain(a) -> int:
    """Station elevation (Open-Meteo, CC BY 4.0) added to real_base.json; elevation-vs-delay test added to real_india.json."""
    from .real import terrain
    r = terrain.run(Path(a.base), Path(a.india), Path(a.cache))
    print(r)
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="ecr_agent", description=f"ECR-OPT agent {__version__} (unofficial research prototype)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init").set_defaults(fn=cmd_init)
    sub.add_parser("doctor").set_defaults(fn=cmd_doctor)
    r = sub.add_parser("run"); r.add_argument("--once", action="store_true"); r.add_argument("--cycles", type=int, default=0); r.set_defaults(fn=cmd_run)
    e = sub.add_parser("export"); e.add_argument("--out", default=str(config.ROOT.parent / "scripts" / "fixtures")); e.set_defaults(fn=cmd_export)
    d = sub.add_parser("depot"); d.add_argument("--n", type=int, default=50); d.add_argument("--rakes", type=int, default=10)
    d.add_argument("--tight", type=float, default=0.6); d.add_argument("--csv"); d.set_defaults(fn=cmd_depot)
    g = sub.add_parser("data"); g.add_argument("--out", default=str(config.ROOT / "data" / "synthetic")); g.add_argument("--rakes", type=int, default=400)
    g.add_argument("--years", type=float, default=3.0); g.add_argument("--seed", type=int, default=42); g.add_argument("--fmt", default="parquet"); g.set_defaults(fn=cmd_data)
    b = sub.add_parser("backtest"); b.add_argument("--data", default=str(config.ROOT / "data" / "synthetic")); b.set_defaults(fn=cmd_backtest)
    rb = sub.add_parser("realbase"); rb.add_argument("--dir", default=str(config.ROOT / "data" / "real")); rb.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_base.json")); rb.set_defaults(fn=cmd_realbase)
    ti = sub.add_parser("import-template"); ti.add_argument("--kind", choices=["all", "failures", "depot", "wheels"], default="all"); ti.add_argument("--out-dir", default=str(config.ROOT.parent / "docs" / "templates")); ti.set_defaults(fn=cmd_import_template)
    for nm, fn in (("import-depot", cmd_import_depot), ("import-wheels", cmd_import_wheels)):
        x = sub.add_parser(nm); x.add_argument("--file", required=True); x.add_argument("--out-dir", default=str(config.ROOT.parent / "ecr" / "data")); x.set_defaults(fn=fn)
    fi = sub.add_parser("import-failures"); fi.add_argument("--file", required=True); fi.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "imported_summary.json")); fi.set_defaults(fn=cmd_import_failures)
    fc = sub.add_parser("fogcheck"); fc.add_argument("--dir", default=str(config.ROOT / "data" / "real")); fc.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_fog.json")); fc.set_defaults(fn=cmd_fogcheck)
    fm = sub.add_parser("fogmodel"); fm.add_argument("--dir", default=str(config.ROOT / "data" / "real")); fm.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "fog_model.json")); fm.set_defaults(fn=cmd_fogmodel)
    ind = sub.add_parser("india"); ind.add_argument("--dir", default=str(config.ROOT / "data" / "real")); ind.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_india.json")); ind.set_defaults(fn=cmd_india)
    hf = sub.add_parser("hfdelays"); hf.add_argument("--dir", default=str(config.ROOT / "data" / "real")); hf.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_hf.json")); hf.set_defaults(fn=cmd_hfdelays)
    cg = sub.add_parser("congestion"); cg.add_argument("--dir", default=str(config.ROOT / "data" / "real")); cg.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_congestion.json")); cg.set_defaults(fn=cmd_congestion)
    ac = sub.add_parser("accidents"); ac.add_argument("--out", default=str(config.ROOT.parent / "ecr" / "data" / "real_accidents.json")); ac.set_defaults(fn=cmd_accidents)
    tr = sub.add_parser("terrain"); tr.add_argument("--base", default=str(config.ROOT.parent / "ecr" / "data" / "real_base.json")); tr.add_argument("--india", default=str(config.ROOT.parent / "ecr" / "data" / "real_india.json")); tr.add_argument("--cache", default=str(config.ROOT / "data" / "real" / "elevation.json")); tr.set_defaults(fn=cmd_terrain)
    rl = sub.add_parser("real"); rl.add_argument("--dir", default=str(config.ROOT / "data" / "real")); rl.set_defaults(fn=cmd_real)
    a = p.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    raise SystemExit(main())
