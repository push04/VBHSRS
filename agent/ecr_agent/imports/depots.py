"""Import real depot visit records (arrival, exam start/end, departure) and summarise durations.
If a scheduled departure and coach count are present, replay each day through the planner and compare it with what actually happened (hindsight durations)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from .. import config
from ..depot import baselines, planner_cpsat
from ..depot.model import WASH_MIN, Instance, Pit, Rake
from ..depot.validator import validate, weighted_lateness
from ..redact import hash_id
from .failures import read_any

COLS = ["rake_id", "depot", "schedule_type", "coaches", "coach_type", "arrival_time", "exam_start", "exam_end", "departure_time", "scheduled_departure", "pit_id"]
TEMPLATE_ROW = ["RAKE-0001", "DHN", "A", "22", "ICF", "2025-01-31 04:10", "2025-01-31 06:00", "2025-01-31 11:30", "2025-01-31 15:00", "2025-01-31 14:00", "Pit-1"]
TIMES = ["arrival_time", "exam_start", "exam_end", "departure_time", "scheduled_departure"]


def template() -> str:
    return ",".join(COLS) + "\n" + ",".join(TEMPLATE_ROW) + "\n"


def _parse(s: pd.Series) -> pd.Series:
    raw = s.astype(str).str.strip()
    iso = raw.str.match(r"^\d{4}-\d{2}-\d{2}")
    t = pd.Series(pd.NaT, index=s.index, dtype="datetime64[ns]")
    t[iso] = pd.to_datetime(raw[iso], errors="coerce", format="ISO8601")
    t[~iso] = pd.to_datetime(raw[~iso], errors="coerce", dayfirst=True)
    return t


def clean(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    df = df.rename(columns={c: c.strip().lower() for c in df.columns})
    need = ["rake_id", "depot", "arrival_time", "exam_start", "exam_end"]
    miss = [c for c in need if c not in df.columns]
    if miss:
        raise ValueError(f"missing required columns: {miss}")
    for c in COLS:
        if c not in df.columns:
            df[c] = ""
    n0 = len(df)
    for c in TIMES:
        df[c] = _parse(df[c])
    df["coaches"] = pd.to_numeric(df["coaches"], errors="coerce")
    bad_t = df[["arrival_time", "exam_start", "exam_end"]].isna().any(axis=1)
    bad_o = ~bad_t & ((df.exam_start < df.arrival_time) | (df.exam_end <= df.exam_start) | ((df.exam_end - df.exam_start) > pd.Timedelta(days=5)))
    dup = df.duplicated(["rake_id", "depot", "arrival_time"], keep="first")
    ok = ~(bad_t | bad_o | dup)
    return df[ok].copy(), {"rows_read": n0, "accepted": int(ok.sum()), "rejected_bad_time": int(bad_t.sum()), "rejected_bad_order": int(bad_o.sum()), "rejected_duplicates": int((dup & ~bad_t & ~bad_o).sum())}


def _q(x, q):
    return round(float(np.quantile(x, q)), 1)


def summarise(df: pd.DataFrame, rep: dict) -> dict:
    df["exam_min"] = (df.exam_end - df.exam_start).dt.total_seconds() / 60
    df["wait_min"] = (df.exam_start - df.arrival_time).dt.total_seconds() / 60
    df["post_min"] = (df.departure_time - df.exam_end).dt.total_seconds() / 60
    rows = []
    for (d, s), g in df.groupby(["depot", "schedule_type"]):
        post = g.post_min.dropna()
        rows.append({"depot": d, "schedule": s or "n/a", "n": len(g), "exam_p50": _q(g.exam_min, .5), "exam_p90": _q(g.exam_min, .9), "exam_mean": round(float(g.exam_min.mean()), 1),
                     "wait_p50": _q(g.wait_min, .5), "wait_p90": _q(g.wait_min, .9), "post_p50": _q(post, .5) if len(post) else None})
    per_depot = []
    for d, g in df.groupby("depot"):
        days = max(1, (g.arrival_time.max() - g.arrival_time.min()).days + 1)
        per_depot.append({"depot": d, "visits": len(g), "per_day": round(len(g) / days, 2), "arrivals_by_hour": np.bincount(g.arrival_time.dt.hour, minlength=24).tolist(),
                          "busy_hours_per_day": round(float(g.exam_min.sum() / 60 / days), 1)})
    return {"schema": "ecr-import-depot/1", "provenance": "user_import", "internal": True, "cleaning": rep,
            "period": {"from": str(df.arrival_time.min().date()), "to": str(df.arrival_time.max().date())}, "by_schedule": sorted(rows, key=lambda r: (r["depot"], -r["n"])), "by_depot": per_depot,
            "notes": ["Wait = arrival to exam start. Exam = exam start to end. Post = exam end to departure (includes wash and shunting).", "Local file only."]}


def replay(df: pd.DataFrame, salt: str, max_rakes: int = 14, time_limit_s: float = 5.0) -> dict | None:
    """Per depot-day: planner vs FIFO vs what happened. Needs coaches and scheduled_departure. Uses hindsight exam durations and pit lengths from config/depots.yaml (unverified)."""
    if df.coaches.isna().all() or df.scheduled_departure.isna().all():
        return {"status": "skipped", "reason": "needs coaches and scheduled_departure columns"}
    cfg = {d["id"]: d for d in config.load_yaml("depots.yaml")["depots"]}
    res = []
    for depot, g in df.dropna(subset=["coaches", "scheduled_departure"]).groupby("depot"):
        pits = [Pit(pit_id=p["id"], capacity=p["icf"]) for p in (cfg.get(depot) or {}).get("pits", []) if p.get("icf")]
        if not pits:
            continue
        cap = max(p.capacity for p in pits)
        for day, gd in g.groupby(g.arrival_time.dt.normalize()):
            gd = gd[(gd.coaches <= cap) & (gd.scheduled_departure > gd.arrival_time)].head(max_rakes)
            if len(gd) < 3:
                continue
            o = pd.Timestamp(day)
            m = lambda t, o=o: int((t - o).total_seconds() // 60)
            rakes = [Rake(rake_id=f"R{i}", coaches=int(r.coaches), arrive=max(0, m(r.arrival_time)), depart=m(r.scheduled_departure), exam_min=max(1, round((r.exam_end - r.exam_start).total_seconds() / 60)))
                     for i, r in enumerate(gd.itertuples())]
            inst = Instance(depot_id=str(depot), pits=pits, rakes=rakes, horizon=max(r.depart for r in rakes) + 2000)
            plan, fifo = planner_cpsat.solve_warm(inst, time_limit_s), baselines.fifo(inst)
            if validate(inst, plan):
                continue
            actual = sum(max(0, m(r.exam_end) + WASH_MIN - rk.depart) for r, rk in zip(gd.itertuples(), rakes, strict=True))
            res.append({"depot": str(depot), "day": str(o.date()), "rakes": len(rakes), "actual": actual, "fifo": weighted_lateness(inst, fifo), "planner": weighted_lateness(inst, plan)})
    if not res:
        return {"status": "skipped", "reason": "no depot-day had 3+ rakes with known pits in config/depots.yaml"}
    r = pd.DataFrame(res)
    r["saving_vs_actual"] = r.actual - r.planner
    return {"status": "ok", "days": len(r), "mean_actual_min": round(float(r.actual.mean()), 1), "mean_fifo_min": round(float(r.fifo.mean()), 1), "mean_planner_min": round(float(r.planner.mean()), 1),
            "days_planner_better_than_actual": int((r.saving_vs_actual > 0).sum()), "days_tied": int((r.saving_vs_actual == 0).sum()), "days_worse": int((r.saving_vs_actual < 0).sum()),
            "caveats": ["Hindsight exam durations (the planner knows them in advance).", "Pit lengths come from config/depots.yaml, unverified.", "Unweighted lateness; wash fixed at the placeholder duration after exam end.", "Not a measured gain."],
            "sample": [{**x, "depot": x["depot"]} for x in res[:12]]}


def run(path: Path, salt: str, do_replay: bool = True) -> dict:
    df, rep = clean(read_any(path))
    if df.empty:
        raise ValueError("no valid rows after cleaning: " + str(rep))
    s = summarise(df, rep)
    s["replay"] = replay(df, salt) if do_replay else None
    df["rid"] = df.rake_id.map(lambda r: hash_id(str(r), salt)) if salt not in ("", "GENERATE_LOCALLY") else ""
    return s
