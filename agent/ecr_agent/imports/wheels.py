"""Import real wheel measurements (per wheelset: date, odometer or km since turning, diameter, flange thickness) and fit wear rates.
Remaining life is computed only against limits in config/limits.yaml; null limits are refused."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from .. import config
from ..mech import wheels as W
from ..redact import hash_id
from .failures import read_any

COLS = ["wheelset_id", "vehicle_class", "measured_on", "km", "diameter_mm", "flange_thickness_mm"]
TEMPLATE_ROW = ["WS-000001", "ICF", "2025-01-31", "120000", "851.5", "27.8"]


def template() -> str:
    return ",".join(COLS) + "\n" + ",".join(TEMPLATE_ROW) + "\n"


def clean(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    df = df.rename(columns={c: c.strip().lower() for c in df.columns})
    miss = [c for c in ("wheelset_id", "km") if c not in df.columns]
    if miss or not ({"diameter_mm", "flange_thickness_mm"} & set(df.columns)):
        raise ValueError(f"missing required columns: {miss or 'diameter_mm or flange_thickness_mm'}")
    for c in COLS:
        if c not in df.columns:
            df[c] = ""
    n0 = len(df)
    for c in ("km", "diameter_mm", "flange_thickness_mm"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
    bad = df.km.isna() | (df.km < 0) | (df.diameter_mm.notna() & ~df.diameter_mm.between(600, 1100)) | (df.flange_thickness_mm.notna() & ~df.flange_thickness_mm.between(10, 40))
    bad |= df.diameter_mm.isna() & df.flange_thickness_mm.isna()
    ok = df[~bad].copy()
    return ok, {"rows_read": n0, "accepted": len(ok), "rejected_out_of_range_or_missing": int(bad.sum())}


def summarise(df: pd.DataFrame, rep: dict, salt: str) -> dict:
    limits = config.load_yaml("limits.yaml")
    out = []
    for param, key, higher_worse in (("diameter_mm", "condemning_diameter_mm", False), ("flange_thickness_mm", "min_flange_thickness_mm", False)):
        rates, per = [], []
        for ws, g in df.dropna(subset=[param]).groupby("wheelset_id"):
            g = g.sort_values("km")
            if len(g) < 3 or g.km.nunique() < 3:
                continue
            r = W.fit_rate(list(zip(g.km.tolist(), g[param].tolist(), strict=True)))
            rates.append(r.p50)
            per.append((ws, g.vehicle_class.iloc[0], float(g[param].iloc[-1]), r))
        if not rates:
            out.append({"parameter": param, "wheelsets_fitted": 0})
            continue
        entry = {"parameter": param, "wheelsets_fitted": len(rates), "rate_mm_per_1000km_p10": round(float(np.quantile(rates, .1)), 4), "rate_mm_per_1000km_p50": round(float(np.median(rates)), 4),
                 "rate_mm_per_1000km_p90": round(float(np.quantile(rates, .9)), 4), "limit_available": False, "near_limit": None}
        classes = {c for _, c, _, _ in per}
        lims = {c: (limits.get(c) or {}).get(key) for c in classes}
        if per and all(v is not None for v in lims.values()):
            entry["limit_available"] = True
            ruls = []
            for ws, c, cur, r in per:
                ruls.append({"wheelset": hash_id(str(ws), salt) if salt not in ("", "GENERATE_LOCALLY") else "n/a", "class": c, "current": cur, **W.rul_km(cur, float(lims[c]), r, higher_is_worse=higher_worse)})
            ruls.sort(key=lambda x: x["rul_km_p50"])
            entry["lowest_rul"] = [{k: (round(v) if isinstance(v, float) and np.isfinite(v) else (None if isinstance(v, float) else v)) for k, v in x.items()} for x in ruls[:10]]
        else:
            entry["limit_note"] = f"limits.yaml has no verified {key} for {sorted(c for c, v in lims.items() if v is None)}; remaining life not computed."
        out.append(entry)
    return {"schema": "ecr-import-wheels/1", "provenance": "user_import", "internal": True, "cleaning": rep, "wheelsets": int(df.wheelset_id.nunique()), "fits": out,
            "notes": ["Rate = least-squares slope of measurement vs km per wheelset (needs 3+ points). Bands are across wheelsets, not prediction intervals.", "Local file only."]}


def run(path: Path, salt: str) -> dict:
    df, rep = clean(read_any(path))
    if df.empty:
        raise ValueError("no valid rows after cleaning: " + str(rep))
    return summarise(df, rep, salt)
