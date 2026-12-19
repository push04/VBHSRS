"""Seeded benchmark: planner vs baselines on many instances, with paired bootstrap intervals (scipy). Honest about ties and losses."""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

from . import baselines, planner_cpsat, planner_ls
from .model import make_instance
from .validator import validate, weighted_lateness

PITS = [("Pit-1", 16), ("Pit-2", 20), ("Pit-3", 22), ("Pit-4", 22)]    # Dhanbad LHB lengths from depots.yaml (unverified)


def run(n: int = 50, rakes: int = 10, tight: float = 0.6, time_limit_s: float = 3.0) -> pd.DataFrame:
    rows = []
    for seed in range(n):
        inst = make_instance("DHN", PITS, rakes, seed, tight=tight)
        plans = {"fifo": baselines.fifo(inst), "edf": baselines.edf(inst), "local": planner_ls.solve(inst, 0.5, seed), "cpsat": planner_cpsat.solve_warm(inst, time_limit_s)}
        row = {"seed": seed}
        for k, p in plans.items():
            row[k] = weighted_lateness(inst, p)
            row[k + "_valid"] = not validate(inst, p)
        rows.append(row)
    return pd.DataFrame(rows)


def summarise(df: pd.DataFrame, vs: str = "fifo", seed: int = 0) -> dict:
    d = (df[vs] - df["cpsat"]).to_numpy(float)       # positive = planner better
    ci = stats.bootstrap((d,), np.mean, confidence_level=0.95, random_state=seed).confidence_interval
    return {"instances": len(d), "mean_weighted_lateness_saved_min": float(d.mean()), "ci95": [float(ci.low), float(ci.high)],
            "planner_better": int((d > 0).sum()), "tie": int((d == 0).sum()), "planner_worse": int((d < 0).sum()),
            "all_valid": bool(df[[c for c in df if c.endswith("_valid")]].all().all())}
