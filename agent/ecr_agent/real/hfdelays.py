"""A year of Indian delays (Hugging Face pjay-in/indian-railways-delays) summarised for the dashboard.

Two configs with different origins, always kept apart:
  kaggle_2025: 2025-02-08 to 2026-02-07, converted from a Kaggle set of unstated origin (MIT, rxydenxd). Delay at each stop only.
  ntes_2026:   2026-10-10 onwards, collected from NTES by the uploader, with reported-vs-estimated flags.
Upstream rights to the underlying NTES data are not established (owner accepted the risk). Raw rows stay local; this module
writes aggregates only. Zone and division of each station come from the GatiShakti/Indian Railways station list on Hugging Face.
"""

from __future__ import annotations

import glob
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

COLS = ["train_number", "category", "start_date", "seq", "station_code", "scheduled_arrival", "arrival_delay_min", "arrival_reported"]
SRC = {"2025-02-08_2026-02-07": "kaggle_2025", "data": "ntes_2026"}


def stations(root: Path) -> pd.DataFrame:
    d = pd.read_parquet(root / "hf_stations" / "data" / "railway_stations.parquet", columns=["entity_uid", "station_name", "division", "railway"])
    d["code"] = d.entity_uid.str.split(":").str[1]
    d["zone"] = d.railway.str.upper().str.strip()
    return d.drop_duplicates("code").set_index("code")


def load(root: Path, st: pd.DataFrame) -> pd.DataFrame:
    parts = []
    for f in sorted(glob.glob(str(root / "hf_delays" / "**" / "*.parquet"), recursive=True)):
        rel = Path(f).relative_to(root / "hf_delays").parts[0]
        t = pq.read_table(f, columns=[c for c in COLS if c in pq.ParquetFile(f).schema.names]).to_pandas()
        t = t[t.arrival_delay_min.notna() & t.scheduled_arrival.notna()]
        t["src"] = SRC[rel]
        t["zone"] = t.station_code.map(st.zone)
        parts.append(t)
    d = pd.concat(parts, ignore_index=True)
    sa = pd.to_datetime(d.scheduled_arrival, utc=True).dt.tz_convert("Asia/Kolkata")
    d["month"] = sa.dt.strftime("%Y-%m")
    d["hour"] = sa.dt.hour
    d["dow"] = sa.dt.dayofweek
    d["delay"] = d.arrival_delay_min.astype("float32")
    return d.drop(columns=["scheduled_arrival", "arrival_delay_min"])


def agg(g: pd.DataFrame) -> dict:
    x = g.delay
    return {"n": len(x), "mean": round(float(x.mean()), 1), "median": round(float(x.median()), 1), "p90": round(float(x.quantile(0.9)), 1), "pct_over_15": round(float((x > 15).mean() * 100, ), 1)}


def forecast(e: pd.DataFrame) -> dict:
    import lightgbm as lgb

    k = e[e.src == "kaggle_2025"].sort_values(["train_number", "start_date", "seq"]).copy()
    k["prev"] = k.groupby(["train_number", "start_date"]).delay.shift(1)
    k["prev_seq"] = k.groupby(["train_number", "start_date"]).seq.shift(1)
    k = k[(k.prev.notna()) & (k.seq - k.prev_seq == 1)]
    k["st"] = k.station_code.astype("category")
    k["tr"] = k.train_number.astype("category")
    cut = "2025-11"
    tr, te = k[k.month < cut], k[k.month >= cut]
    f = ["prev", "seq", "hour", "dow", "st", "tr"]
    m = lgb.LGBMRegressor(n_estimators=250, learning_rate=0.08, num_leaves=63, objective="l1", verbose=-1).fit(tr[f], tr.delay)
    mae = float(np.abs(m.predict(te[f]) - te.delay).mean())
    cf = float(np.abs(te.prev - te.delay).mean())
    return {"train_months": f"{tr.month.min()} to {tr.month.max()}", "test_months": f"{te.month.min()} to {te.month.max()}", "rows": len(te), "mae_lightgbm": round(mae, 2), "mae_carry_forward": round(cf, 2), "improvement_vs_carry_forward_pct": round(100 * (cf - mae) / cf, 1)}


def run(root: Path, out: Path) -> dict:
    st = stations(root)
    d = load(root, st)
    ecr = d[d.zone == "ECR"].copy()
    ecr["division"] = ecr.station_code.map(st.division)
    res: dict = {
        "schema": "ecr-hf-delays/1",
        "provenance": "observed",
        "source": "Hugging Face pjay-in/indian-railways-delays (CC BY 4.0 as declared by the uploader); stations: therajasekhar/india-public-railway-stations (licence 'other')",
        "caveat_rights": "Upstream rights to the NTES-derived data are not established. Raw rows are not published; only aggregates are shown.",
        "rows_all": len(d),
        "rows_ecr": len(ecr),
        "stations_ecr": int(ecr.station_code.nunique()),
        "ecr_stations_listed": int((st.zone == "ECR").sum()),
        "configs": {s: {"from": g.month.min(), "to": g.month.max(), "rows": len(g)} for s, g in d.groupby("src")},
    }
    res["monthly_ecr"] = [{"month": m, "src": s, **agg(g)} for (m, s), g in ecr.groupby(["month", "src"])]
    res["zones_year"] = sorted(
        [{"zone": z, **agg(g)} for z, g in d[d.src == "kaggle_2025"].groupby("zone") if len(g) > 5000 and z in {"ECR", "ER", "NR", "NER", "NCR", "NFR", "SER", "SECR", "ECOR", "CR", "WR", "SR", "SCR", "SWR", "NWR", "WCR"}],
        key=lambda r: -r["mean"],
    )
    res["divisions_ecr"] = sorted([{"division": v, **agg(g)} for v, g in ecr[ecr.src == "kaggle_2025"].groupby("division") if len(g) > 2000], key=lambda r: -r["mean"])
    ek = ecr[ecr.src == "kaggle_2025"]
    season = {"winter (Dec-Jan)": ek.month.str[5:].isin(["12", "01"]), "monsoon (Jul-Sep)": ek.month.str[5:].isin(["07", "08", "09"]), "summer (Apr-Jun)": ek.month.str[5:].isin(["04", "05", "06"])}
    res["hour_by_season"] = {k: [round(float(ek[m & (ek.hour == h)].delay.mean()), 1) if (m & (ek.hour == h)).sum() > 200 else None for h in range(24)] for k, m in season.items()}
    res["by_dow"] = [round(float(ek[ek.dow == i].delay.mean()), 1) for i in range(7)]
    cat = ek.groupby("category").delay.agg(["mean", "size"])
    res["by_category"] = [{"category": c or "unlabelled", "mean": round(float(r["mean"]), 1), "n": int(r["size"])} for c, r in cat.sort_values("size", ascending=False).head(8).iterrows()]
    res["forecast"] = forecast(ecr)
    res["caveats"] = [
        "Delays here can be negative (early running); the September 2024 set clips at 0, so the two are not comparable by mean.",
        "The 2025 config keeps only 'clean' runs (57% of the source's rows) and has a single timetable snapshot, so scheduled times are approximate.",
        "No data between 8 Feb 2026 and 10 Oct 2026, so a full seasonal cycle is covered once, by the 2025 config.",
        "Passenger and mail/express trains only; freight and local services are absent.",
    ]
    out.write_text(json.dumps(res, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return res
