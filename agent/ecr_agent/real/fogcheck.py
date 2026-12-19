"""Observed fog climatology from airport METAR (IEM) and a check of the dashboard's fog heuristic against it.
Pairs: Patna (VEPT) with ERA5 point PNBE, Gaya (VEGY) with GAYA. Fog = observed visibility below 1000 m."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

PAIRS = {"VEPT": "PNBE", "VEGY": "GAYA"}
NAMES = {"VEPT": "Patna", "VEGY": "Gaya", "VERC": "Ranchi", "VEBN": "Varanasi"}


def climatology(m: pd.DataFrame) -> dict:
    m = m.dropna(subset=["vis_m"]).copy()
    m["ist"] = m["valid"] + pd.Timedelta(hours=5, minutes=30)
    m["fog"] = m.vis_m < 1000
    m["dense"] = m.vis_m < 200
    out = {}
    for st, g in m.groupby("station"):
        # one value per clock hour: the worst (lowest) visibility reported in that hour
        hr = g.groupby(g.ist.dt.floor("h")).agg(vis=("vis_m", "min"), fog=("fog", "max"), dense=("dense", "max")).reset_index()
        hr["month"], hr["hour"] = hr.ist.dt.month, hr.ist.dt.hour
        out[st] = {"name": NAMES.get(st, st), "hours": len(hr), "years": f"{g.ist.dt.year.min()}-{g.ist.dt.year.max()}",
                   "fog_pct_by_month": [round(float(100 * hr[hr.month == k].fog.mean()), 2) if (hr.month == k).any() else None for k in range(1, 13)],
                   "dense_pct_by_month": [round(float(100 * hr[hr.month == k].dense.mean()), 2) if (hr.month == k).any() else None for k in range(1, 13)],
                   "fog_pct_by_hour_winter": [round(float(100 * hr[(hr.hour == k) & hr.month.isin([12, 1, 2])].fog.mean()), 2) for k in range(24)]}
    return out


def validate(m: pd.DataFrame, era: pd.DataFrame) -> list[dict]:
    res = []
    m = m.dropna(subset=["vis_m"]).copy()
    m["hour"] = (m["valid"] + pd.Timedelta(hours=5, minutes=30)).dt.floor("h")  # METAR valid time is UTC; the ERA5 file is in IST, so compare in IST hours
    for st, es in PAIRS.items():
        g = m[m.station == st].groupby("hour").vis_m.min().rename("vis").reset_index()
        e = era[era.station == es].copy()
        e["hour"] = e["time"]
        j = e.merge(g, on="hour", how="inner")
        if len(j) < 1000 or j.vis.lt(1000).sum() < 20:
            continue
        y = (j.vis < 1000).astype(int)
        s = j.fog_risk.to_numpy()
        auc = roc_auc_score(y, s)
        rule = ((j.relative_humidity_2m >= 95) & ((j.temperature_2m - j.dew_point_2m) <= 1.0)) | (s >= 0.5)  # the dashboard's dew_or_fog rule (without live visibility)
        tp, fp, fn = int((rule & (y == 1)).sum()), int((rule & (y == 0)).sum()), int((~rule & (y == 1)).sum())
        res.append({"airport": st, "era5_point": es, "hours": len(j), "fog_hours": int(y.sum()), "base_rate_pct": round(100 * float(y.mean()), 2), "auc_fog_risk": round(float(auc), 3),
                    "rule_flagged_pct": round(100 * float(rule.mean()), 2), "rule_precision": round(tp / max(1, tp + fp), 3), "rule_recall": round(tp / max(1, tp + fn), 3)})
    return res


def run(real_dir: Path) -> dict:
    m = pd.read_parquet(real_dir / "visibility" / "metar_visibility.parquet")
    era = pd.read_parquet(real_dir / "weather" / "era5_ecr_hourly.parquet")
    return {"schema": "ecr-real-fog/1", "provenance": "observed", "source": "Iowa Environmental Mesonet METAR archive (airport visibility)", "climatology": climatology(m),
            "heuristic_check": validate(m, era), "notes": ["Fog = visibility below 1000 m at the airport, not at the railway.", "ERA5-based fog_risk is a heuristic from temperature, dew point, humidity and wind; this check says how well it matches observed fog at two airports.",
                                                           "Airports are tens of km from the main lines; local fog at stations can differ."]}


def main(real_dir: Path, out: Path) -> None:
    import json
    r = run(real_dir)
    out.write_text(json.dumps(r, indent=1), encoding="utf-8")
    print(f"wrote {out}")
    for x in r["heuristic_check"]:
        print(x)
    _ = np
