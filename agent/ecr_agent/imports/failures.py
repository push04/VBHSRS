"""Import en-route failure / detention records from a CSV or Excel export, map causes to the taxonomy, and summarise.
Nothing is guessed: unmapped causes and bad rows are counted and reported."""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import pandas as pd

from .. import config
from ..redact import hash_id

REQUIRED = ["event_time", "stop_minutes"]
COLS = ["event_time", "train_no", "section_or_station", "cause_code", "cause_text", "stop_minutes", "downstream_delay_minutes", "coach_type", "rake_id", "remarks"]
TEMPLATE_ROW = ["2025-01-31 06:40", "12345", "DHN-GMO", "BRAKE_BINDING", "", "22", "35", "ICF", "RAKE-0001", ""]


def template() -> str:
    return ",".join(COLS) + "\n" + ",".join(TEMPLATE_ROW) + "\n"


def read_any(path: Path) -> pd.DataFrame:
    if path.suffix.lower() in (".xlsx", ".xls"):
        return pd.read_excel(path, dtype=str)
    return pd.read_csv(path, dtype=str, keep_default_na=False)


def map_cause(code: str, text: str, tax: dict, rules: dict) -> str:
    c = (code or "").strip().upper().replace(" ", "_")
    if c in tax:
        return c
    t = f" {(text or code or '').lower()} "
    for k, words in rules.items():
        if any(w in t for w in words):
            return k
    return "UNMAPPED"


def clean(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    df = df.rename(columns={c: c.strip().lower() for c in df.columns})
    missing = [c for c in REQUIRED if c not in df.columns]
    if missing or not ({"cause_code", "cause_text"} & set(df.columns)):
        raise ValueError(f"missing required columns: {missing or 'cause_code or cause_text'}")
    for c in COLS:
        if c not in df.columns:
            df[c] = ""
    n0 = len(df)
    raw = df["event_time"].astype(str).str.strip()
    iso = raw.str.match(r"^\d{4}-\d{2}-\d{2}")  # ISO dates are year-month-day; everything else is read day-first (Indian exports)
    t = pd.Series(pd.NaT, index=df.index, dtype="datetime64[ns]")
    t[iso] = pd.to_datetime(raw[iso], errors="coerce", format="ISO8601")
    t[~iso] = pd.to_datetime(raw[~iso], errors="coerce", dayfirst=True)
    df["event_time"] = t
    df["stop_minutes"] = pd.to_numeric(df["stop_minutes"], errors="coerce")
    df["downstream_delay_minutes"] = pd.to_numeric(df["downstream_delay_minutes"], errors="coerce")
    bad_time, bad_min = df["event_time"].isna(), df["stop_minutes"].isna() | (df["stop_minutes"] < 0) | (df["stop_minutes"] > 1440)
    dup = df.duplicated(["event_time", "train_no", "section_or_station", "cause_code", "cause_text", "stop_minutes"], keep="first")
    ok = ~(bad_time | bad_min | dup)
    rep = {"rows_read": n0, "accepted": int(ok.sum()), "rejected_bad_time": int(bad_time.sum()), "rejected_bad_minutes": int((bad_min & ~bad_time).sum()), "rejected_duplicates": int((dup & ~bad_time & ~bad_min).sum())}
    return df[ok].copy(), rep


def _q(x: pd.Series, q: float) -> float:
    return round(float(np.quantile(x, q)), 1)


def summarise(df: pd.DataFrame, rep: dict, salt: str) -> dict:
    tax = config.load_yaml("taxonomy.yaml")["causes"]
    rules = config.load_yaml("cause_aliases.yaml")["rules"]
    df["cause"] = [map_cause(c, t, tax, rules) for c, t in zip(df["cause_code"], df["cause_text"], strict=True)]
    df["dept"] = df["cause"].map(lambda c: tax.get(c, {}).get("dept", "unmapped"))
    tot = df["stop_minutes"].sum() or 1.0
    by_dept = [{"dept": d, "events": len(g), "stop_min": round(float(g.stop_minutes.sum()), 1), "share": round(float(g.stop_minutes.sum() / tot), 3),
                "median": _q(g.stop_minutes, .5), "p90": _q(g.stop_minutes, .9)} for d, g in df.groupby("dept")]
    by_cause = []
    for c, g in df.groupby("cause"):
        sig = None
        if len(g) >= 30 and (g.stop_minutes > 0).all():
            sig = round(float(np.std(np.log(g.stop_minutes), ddof=1)), 2)
        by_cause.append({"cause": c, "dept": tax.get(c, {}).get("dept", "unmapped"), "events": len(g), "stop_min": round(float(g.stop_minutes.sum()), 1), "median": _q(g.stop_minutes, .5),
                         "mean": round(float(g.stop_minutes.mean()), 1), "p90": _q(g.stop_minutes, .9), "ln_sigma": sig})
    monthly = df.groupby(df.event_time.dt.to_period("M")).agg(events=("stop_minutes", "size"), stop_min=("stop_minutes", "sum")).reset_index()
    hours = np.bincount(df.event_time.dt.hour, minlength=24).tolist()
    secs = df[df.section_or_station.str.strip() != ""].groupby("section_or_station").agg(events=("stop_minutes", "size"), stop_min=("stop_minutes", "sum")).sort_values("stop_min", ascending=False).head(15).reset_index()
    rk = df[df.rake_id.str.strip() != ""].groupby("rake_id").size()
    rep_rakes = [{"rake": hash_id(r, salt), "events": int(n)} for r, n in rk[rk >= 2].sort_values(ascending=False).head(15).items()] if salt not in ("", "GENERATE_LOCALLY") else []
    pri = config.load_yaml("duration_priors.yaml")
    return {"schema": "ecr-import-failures/1", "provenance": "user_import", "internal": True,
            "period": {"from": str(df.event_time.min().date()), "to": str(df.event_time.max().date())}, "cleaning": rep,
            "unmapped_events": int((df.cause == "UNMAPPED").sum()), "totals": {"events": len(df), "stop_min": round(float(df.stop_minutes.sum()), 1),
                                                                        "downstream_delay_min": round(float(df.downstream_delay_minutes.fillna(0).sum()), 1)},
            "by_dept": sorted(by_dept, key=lambda x: -x["stop_min"]), "by_cause": sorted(by_cause, key=lambda x: -x["stop_min"]),
            "monthly": [{"month": str(r.event_time), "events": int(r.events), "stop_min": round(float(r.stop_min), 1)} for r in monthly.itertuples()],
            "by_hour": hours, "top_sections": [{"section": r.section_or_station, "events": int(r.events), "stop_min": round(float(r.stop_min), 1)} for r in secs.itertuples()],
            "repeat_rakes_hashed": rep_rakes, "priors_note": f"Foreign-data lognormal sigma priors in duration_priors.yaml: {pri.get('sigma_by_dept') or pri}",
            "notes": ["Local file only. Not published unless ECR_ALLOW_REAL_DATA=true and written permission exists.", "Unmapped causes are excluded from department shares only if you map them; edit config/cause_aliases.yaml."]}


def run(path: Path, salt: str) -> dict:
    df, rep = clean(read_any(path))
    if df.empty:
        raise ValueError("no valid rows after cleaning: " + str(rep))
    s = summarise(df, rep, salt)
    if math.isnan(s["totals"]["stop_min"]):
        raise ValueError("stop minutes sum is NaN")
    return s
