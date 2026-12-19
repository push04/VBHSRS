"""Backtests on the synthetic dataset. Time-based splits only; each model is compared with a simple baseline. Results describe how well a
method recovers a known generator, not real-world performance."""
from __future__ import annotations

from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, mean_absolute_error, roc_auc_score

from ..depot import baselines, planner_cpsat
from ..depot.model import WASH_MIN, Instance, Pit, Rake
from ..depot.validator import weighted_lateness
from ..mech.wheels import fit_rate


def _load(d: Path, name: str) -> pd.DataFrame:
    return pd.read_parquet(d / f"{name}.parquet")


def brake_binding(d: Path) -> dict:
    """Next-day brake-binding risk per rake. Features use only information available before the day (no leakage)."""
    R, W, D = _load(d, "rakes"), _load(d, "weather"), _load(d, "rake_daily")
    D = D.sort_values(["rake_id", "day"]).merge(R[["rake_id", "type", "age_years", "dv_age_years", "wsp_fitted"]], on="rake_id").merge(W[["date", "adhesion_index"]], on="date")
    g = D.groupby("rake_id")["brake_binding"]
    cum = g.cumsum()
    D["prior_bb_30d"] = (cum.groupby(D.rake_id).shift(1) - cum.groupby(D.rake_id).shift(31)).fillna(0)
    D["type_code"] = D["type"].astype("category").cat.codes
    feats = ["age_years", "dv_age_years", "wsp_fitted", "days_since_schedule", "adhesion_index", "prior_bb_30d", "type_code"]
    tr, te = D[D.split == "train"], D[D.split == "test"]
    y, yt = tr.brake_binding.astype(int), te.brake_binding.astype(int)
    m = lgb.LGBMClassifier(n_estimators=250, learning_rate=0.05, num_leaves=15, min_child_samples=50, subsample=0.8, subsample_freq=1, colsample_bytree=0.8, verbose=-1, random_state=1).fit(tr[feats].astype(float), y)
    p = m.predict_proba(te[feats].astype(float))[:, 1]
    fixed = LogisticRegression(max_iter=300).fit(tr[["days_since_schedule"]], y)          # fixed-interval baseline: only the schedule clock
    pb = fixed.predict_proba(te[["days_since_schedule"]])[:, 1]
    top = np.argsort(-p)[: max(1, len(p) // 20)]
    return {"test_rows": len(te), "events": int(yt.sum()), "auc_lightgbm": round(roc_auc_score(yt, p), 3), "auc_fixed_interval": round(roc_auc_score(yt, pb), 3), "auc_base_rate": 0.5,
            "pr_auc_lightgbm": round(average_precision_score(yt, p), 4), "pr_auc_fixed_interval": round(average_precision_score(yt, pb), 4), "base_rate": round(float(yt.mean()), 5),
            "events_captured_in_top5pct": round(float(yt.to_numpy()[top].sum() / max(1, yt.sum())), 3), "top_feature": feats[int(np.argmax(m.feature_importances_))]}


def wheel_rates(d: Path, sample: int = 600, seed: int = 0) -> dict:
    """Fit wear rate per wheelset on train-period measurements; check recovery of the planted rate and the band's coverage."""
    M, T = _load(d, "wheel_measurements"), _load(d, "truth_wheelsets").set_index("wheelset_id")
    ids = np.random.default_rng(seed).choice(T.index.to_numpy(), min(sample, len(T)), replace=False)
    sub = M[(M.split == "train") & M.wheelset_id.isin(ids)]
    rows = []
    for wid, g in sub.groupby("wheelset_id"):
        r = fit_rate(list(zip(g.km.astype(float), g.diameter_mm.astype(float), strict=True)))
        t = T.loc[wid, "rate_mm_per_1000km"]
        rows.append((r.p50, r.p10, r.p90, t))
    a = np.array(rows)
    cover = float(np.mean((a[:, 3] >= a[:, 1]) & (a[:, 3] <= a[:, 2])))
    return {"wheelsets": len(a), "mae_rate_mm_per_1000km": round(float(np.abs(a[:, 0] - a[:, 3]).mean()), 4), "mean_true_rate": round(float(a[:, 3].mean()), 3),
            "relative_error_pct": round(float(100 * np.abs(a[:, 0] - a[:, 3]).mean() / a[:, 3].mean()), 2), "band_coverage_of_truth": round(cover, 3), "note": "band is an in-sample conformal proxy; coverage below nominal means it is too narrow"}


def delay_forecast(d: Path) -> dict:
    """Next-hour mean delay per section: LightGBM vs 'carry the current delay forward'."""
    N = _load(d, "network_hourly").sort_values(["section_idx", "hour"]).copy()
    g = N.groupby("section_idx")["mean_delay_min"]
    N["lag1"], N["lag24"], N["roll6"] = g.shift(1), g.shift(24), g.transform(lambda s: s.shift(1).rolling(6).mean())
    N["target"] = g.shift(-1)
    N["load_next"] = N.groupby("section_idx")["loading_pct"].shift(-1)       # next-hour schedule loading is known in advance (timetable)
    N["hod"] = N.hour % 24
    N["cur"] = N.mean_delay_min
    N = N.dropna()
    feats = ["cur", "lag1", "lag24", "roll6", "loading_pct", "load_next", "hod", "section_idx"]
    tr, te = N[N.split == "train"], N[N.split == "test"]
    m = lgb.LGBMRegressor(n_estimators=300, learning_rate=0.05, num_leaves=31, subsample=0.8, subsample_freq=1, verbose=-1, random_state=1).fit(tr[feats], tr.target)
    p = m.predict(te[feats])
    mae_m, mae_p = mean_absolute_error(te.target, p), mean_absolute_error(te.target, te.cur)
    return {"test_rows": len(te), "mae_lightgbm_min": round(mae_m, 3), "mae_carry_forward_min": round(mae_p, 3), "improvement_pct": round(100 * (mae_p - mae_m) / mae_p, 1)}


def depot_planner(d: Path, days: int = 40, per_day: int = 8) -> dict:
    """Replay test-period arrival days for Dhanbad-like pits: CP-SAT planner vs FIFO."""
    A = _load(d, "depot_arrivals")
    A = A[A.split == "test"]
    pits = [Pit(pit_id=f"Pit-{i + 1}", capacity=c) for i, c in enumerate([16, 20, 22, 22])]
    diffs = []
    for (_, _), g in list(A.groupby(["depot", "day"]))[: days * 3]:
        if len(g) < per_day:
            continue
        g = g.head(per_day)
        rs = [Rake(rake_id=f"R{i}", coaches=int(r.coaches), arrive=int(r.minute_of_day), depart=int(r.minute_of_day + r.exam_min + WASH_MIN + r.slack_min * 0.5), exam_min=int(r.exam_min)) for i, r in enumerate(g.itertuples())]
        inst = Instance(depot_id="DHN", pits=pits, rakes=rs)
        diffs.append(weighted_lateness(inst, baselines.fifo(inst)) - weighted_lateness(inst, planner_cpsat.solve_warm(inst, 2.0)))
        if len(diffs) >= days:
            break
    x = np.array(diffs, float)
    return {"days_replayed": len(x), "mean_lateness_saved_min": round(float(x.mean()), 1) if len(x) else None, "days_better": int((x > 0).sum()), "days_tied": int((x == 0).sum()), "days_worse": int((x < 0).sum())}


def run_all(d: Path) -> dict:
    return {"brake_binding": brake_binding(d), "wheel_rates": wheel_rates(d), "delay_forecast": delay_forecast(d), "depot_planner": depot_planner(d)}
