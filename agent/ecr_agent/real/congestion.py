"""Congestion, bottleneck and recovery analysis on a year of ECR stop-level delays (community data, unverified origin).

Three questions, each answered with held-out checks and confidence intervals:
  1. Does a denser timetable at a station add delay?  (fixed-effects regression, block bootstrap by day, per-station slopes)
  2. Where does a train lose time between stops, and where is extra running-time allowance (recovery) worth its cost?
  3. How much of a train's next delay can be forecast, with honest uncertainty?  (quantile LightGBM, coverage checked)
Everything here is observational: an association, not proof of cause. Freight, local trains and failures are not in the data.
"""

from __future__ import annotations

import glob
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

COLS = ["train_number", "start_date", "seq", "station_code", "scheduled_arrival", "arrival_delay_min"]
WIN = 10  # minutes either side that define "another train at the same station at about the same time"
SRC = {"2025-02-08_2026-02-07": "y2025", "data": "y2026"}


def load_ecr(root: Path, ecr_codes: set[str]) -> pd.DataFrame:
    parts = []
    for f in sorted(glob.glob(str(root / "hf_delays" / "**" / "*.parquet"), recursive=True)):
        rel = Path(f).relative_to(root / "hf_delays").parts[0]
        t = pq.read_table(f, columns=COLS).to_pandas()
        t = t[t.station_code.isin(ecr_codes) & t.arrival_delay_min.notna() & t.scheduled_arrival.notna()]
        if len(t):
            t["src"] = SRC[rel]
            parts.append(t)
    d = pd.concat(parts, ignore_index=True)
    sa = pd.to_datetime(d.scheduled_arrival, utc=True)
    d["t"] = ((sa - pd.Timestamp("1970-01-01", tz="UTC")) // pd.Timedelta(minutes=1)).astype("int64")  # minutes since epoch
    ist = sa.dt.tz_convert("Asia/Kolkata")
    d["hour"] = ist.dt.hour.astype("int8")
    d["month"] = ist.dt.strftime("%Y-%m")
    d["day"] = ist.dt.strftime("%Y-%m-%d")
    d["delay"] = d.arrival_delay_min.astype("float32")
    d["start_date"] = d.start_date.astype(str)
    return d.drop(columns=["scheduled_arrival", "arrival_delay_min"])


def add_density(d: pd.DataFrame) -> pd.DataFrame:
    """Number of other rows at the same station within +-WIN minutes of scheduled arrival (all dates, so same-day by construction)."""
    d = d.sort_values(["src", "station_code", "t"]).reset_index(drop=True)
    dens = np.zeros(len(d), dtype="int16")
    for idx in d.groupby(["src", "station_code"]).indices.values():
        t = d.t.values[idx]
        dens[idx] = np.searchsorted(t, t + WIN, side="right") - np.searchsorted(t, t - WIN, side="left") - 1
    d["dens"] = dens
    return d


def pairs(d: pd.DataFrame) -> pd.DataFrame:
    d = d.sort_values(["src", "train_number", "start_date", "seq"]).reset_index(drop=True)
    g = d.groupby(["src", "train_number", "start_date"], sort=False)
    for c in ("delay", "station_code", "seq", "t"):
        d["p_" + c] = g[c].shift(1)
    p = d[(d.p_delay.notna()) & (d.seq - d.p_seq == 1) & (d.t - d.p_t > 0)].copy()
    p["gain"] = p.delay - p.p_delay  # minutes added (+) or recovered (-) between the two stops
    p["run_min"] = p.t - p.p_t
    p["sec"] = p.p_station_code + ">" + p.station_code
    return p


def _resid(y: np.ndarray, groups: list[np.ndarray]) -> np.ndarray:
    """Alternating projections: remove several categorical fixed effects (station, hour, month) from y."""
    r = y.astype("float64").copy()
    for _ in range(6):
        for g in groups:
            s = np.bincount(g, weights=r)
            n = np.bincount(g)
            r -= (s / np.maximum(n, 1))[g]
    return r


def density_effect(p: pd.DataFrame, rng: np.random.Generator) -> dict:
    """gain ~ density + incoming delay with station, hour-of-day and month fixed effects. Block bootstrap by calendar day."""
    p = p[(p.gain.abs() < 240)]
    codes = [pd.factorize(p[c])[0] for c in ("station_code", "hour", "month")]
    y = _resid(p.gain.values, codes)
    out = {}
    for name, cols in (("density_only", ["dens"]), ("density_and_incoming_delay", ["dens", "p_delay"])):
        X = np.column_stack([_resid(p[c].values.astype("float64"), codes) for c in cols])
        beta = np.linalg.lstsq(X, y, rcond=None)[0]
        day = pd.factorize(p.day)[0]
        nd = day.max() + 1
        xx = np.zeros((nd, len(cols), len(cols)))
        xy = np.zeros((nd, len(cols)))
        for i in range(len(cols)):
            xy[:, i] = np.bincount(day, weights=X[:, i] * y, minlength=nd)
            for j in range(len(cols)):
                xx[:, i, j] = np.bincount(day, weights=X[:, i] * X[:, j], minlength=nd)
        bs = []
        for _ in range(300):
            k = rng.integers(0, nd, nd)
            bs.append(np.linalg.solve(xx[k].sum(0), xy[k].sum(0))[0])
        lo, hi = np.percentile(bs, [2.5, 97.5])
        out[name] = {"min_per_extra_train": round(float(beta[0]), 3), "ci95": [round(float(lo), 3), round(float(hi), 3)], "n": len(p), "days": int(nd)}
    out["density_mean"] = round(float(p.dens.mean()), 2)
    out["density_p90"] = float(p.dens.quantile(0.9))
    return out


def station_slopes(p: pd.DataFrame, names: dict[str, str], min_n: int = 4000) -> list[dict]:
    """Per-station slope of added delay on density, controlling for incoming delay and hour. Ranked by how congestion-sensitive."""
    rows = []
    p = p[(p.gain.abs() < 240)]
    for st, g in p.groupby("station_code"):
        if len(g) < min_n or g.dens.mean() < 0.5 or g.dens.std() < 0.5:
            continue
        X = np.column_stack([np.ones(len(g)), g.dens.values, g.p_delay.values, pd.get_dummies(g.hour).values[:, 1:].astype(float)])
        y = g.gain.values.astype(float)
        beta, *_ = np.linalg.lstsq(X, y, rcond=None)
        res = y - X @ beta
        # day-clustered SE for the density coefficient
        day = pd.factorize(g.day)[0]
        XtXi = np.linalg.pinv(X.T @ X)
        sc = np.zeros((day.max() + 1, X.shape[1]))
        for j in range(X.shape[1]):
            sc[:, j] = np.bincount(day, weights=X[:, j] * res)
        se = float(np.sqrt((XtXi @ (sc.T @ sc) @ XtXi)[1, 1]))
        rows.append({"code": st, "name": names.get(st, st), "n": len(g), "mean_dens": round(float(g.dens.mean()), 1), "slope": round(float(beta[1]), 3), "se": round(se, 3), "mean_gain": round(float(g.gain.mean()), 2)})
    for r in rows:
        r["z"] = round(r["slope"] / r["se"], 1) if r["se"] > 0 else 0.0
    return sorted(rows, key=lambda r: -r["z"])


def recovery_plan(p: pd.DataFrame, train_end: str, tests: dict[str, pd.DataFrame], names: dict[str, str]) -> dict:
    """Where would extra scheduled running time pay? Evaluated by replaying held-out runs with the allowance applied.

    Allowance of s minutes on a section lowers the arrival delay at its end by min(s, max(delay,0)) and passes that on down the chain.
    The cost is s scheduled minutes for every train that uses the section. This trades scheduled time for punctuality; it adds no capacity.
    """
    tr = p[p.month < train_end]
    sec = tr.groupby("sec").agg(n=("delay", "size"), run=("run_min", "median"), a=("p_station_code", "first"), b=("station_code", "first"))
    sec = sec[sec.n >= 400]
    cand = []  # (marginal rate, section, minute index k)
    for s, row in sec.iterrows():
        d = tr.loc[tr.sec == s, "delay"].values
        for k in range(1, 6):
            cand.append((float((d >= k).mean()), s, k))
    cand.sort(reverse=True)

    def plan(budget_min: int, tau: float):
        out: dict[str, int] = {}
        for rate, s, k in cand:
            if rate < tau or sum(out.values()) >= budget_min:
                break
            if out.get(s, 0) == k - 1:
                out[s] = k
        return out

    def replay(df: pd.DataFrame, alloc: dict[str, int]) -> dict:
        df = df.sort_values(["src", "train_number", "start_date", "seq"])
        new = np.empty(len(df))
        d0 = df.delay.values
        pd_ = df.p_delay.values
        sec_ = df.sec.values
        key = (df.train_number + "|" + df.start_date).values
        seq = df.seq.values
        prev_new = np.nan
        prev_key, prev_seq = None, None
        saved = 0.0
        added_sched = 0.0
        for i in range(len(df)):
            cont = prev_key == key[i] and prev_seq is not None and seq[i] - prev_seq == 1 and not np.isnan(prev_new)
            din = prev_new if cont else pd_[i]
            g = d0[i] - pd_[i]
            s = alloc.get(sec_[i], 0)
            v = max(din + g - s, min(d0[i], 0.0)) if s else din + g
            new[i] = v
            saved += d0[i] - v
            added_sched += s
            prev_new, prev_key, prev_seq = v, key[i], seq[i]
        return {"n": len(df), "mean_delay_before": round(float(d0.mean()), 2), "mean_delay_after": round(float(new.mean()), 2), "delay_minutes_saved_per_arrival": round(float(saved) / len(df), 2), "scheduled_minutes_added_per_arrival": round(added_sched / len(df), 2), "pct_over_15_before": round(float((d0 > 15).mean() * 100), 1), "pct_over_15_after": round(float((new > 15).mean() * 100), 1)}

    res = {"sections_considered": len(sec), "train_months_before": train_end, "options": []}
    for budget, tau in ((10, 0.5), (25, 0.45), (50, 0.4), (100, 0.35)):
        al = plan(budget, tau)
        top = sorted(al.items(), key=lambda kv: -kv[1])[:12]
        res["options"].append(
            {
                "budget_minutes": budget,
                "min_hit_rate": tau,
                "sections": len(al),
                "total_allowance_minutes": int(sum(al.values())),
                "top": [{"a": names.get(s.split(">")[0], s.split(">")[0]), "b": names.get(s.split(">")[1], s.split(">")[1]), "add_min": k, "median_run_min": float(sec.loc[s, "run"])} for s, k in top],
                "held_out": {nm: replay(df, al) for nm, df in tests.items()},
            }
        )
    return res


def forecast(p: pd.DataFrame, train_end: str) -> dict:
    """Quantile LightGBM for the arrival delay at the next stop; checks calibration of the 10-90% band on held-out months."""
    import lightgbm as lgb

    q = p[(p.src == "y2025") & (p.run_min < 600)].copy()
    q["st"] = q.station_code.astype("category")
    q["pst"] = q.p_station_code.astype("category")
    q["tr"] = q.train_number.astype("category")
    f = ["p_delay", "run_min", "hour", "seq", "dens", "st", "pst", "tr"]
    tr, te = q[q.month < train_end], q[q.month >= train_end]
    out = {"train_before": train_end, "test_rows": len(te)}
    preds = {}
    for a in (0.1, 0.5, 0.9):
        m = lgb.LGBMRegressor(objective="quantile", alpha=a, n_estimators=250, learning_rate=0.08, num_leaves=63, verbose=-1).fit(tr[f], tr.delay)
        preds[a] = m.predict(te[f])
    y = te.delay.values
    out["mae_median"] = round(float(np.abs(preds[0.5] - y).mean()), 2)
    out["mae_carry_forward"] = round(float(np.abs(te.p_delay.values - y).mean()), 2)
    out["band_10_90_coverage_pct"] = round(float(((y >= preds[0.1]) & (y <= preds[0.9])).mean() * 100), 1)
    out["below_p10_pct"] = round(float((y < preds[0.1]).mean() * 100), 1)
    out["above_p90_pct"] = round(float((y > preds[0.9]).mean() * 100), 1)
    out["improvement_vs_carry_forward_pct"] = round(100 * (out["mae_carry_forward"] - out["mae_median"]) / out["mae_carry_forward"], 1)
    big = te.p_delay.values > 30
    out["late_trains_over_30"] = {"rows": int(big.sum()), "mae_median": round(float(np.abs(preds[0.5][big] - y[big]).mean()), 2), "mae_carry_forward": round(float(np.abs(te.p_delay.values[big] - y[big]).mean()), 2)}
    return out


def decompose(root: Path, st: pd.DataFrame) -> dict:
    """Is ECR delay imported from other zones or generated inside ECR? Uses whole runs of every train that touches ECR (2025 config)."""
    files = sorted(glob.glob(str(root / "hf_delays" / "2025-02-08_2026-02-07" / "**" / "*.parquet"), recursive=True))
    zone = st.zone
    ecr_codes = set(st.index[st.zone == "ECR"])
    cols = ["train_number", "start_date", "seq", "station_code", "arrival_delay_min", "scheduled_arrival"]
    raw = pd.concat([pq.read_table(f, columns=cols).to_pandas() for f in files], ignore_index=True)
    raw = raw[raw.arrival_delay_min.notna()]
    touch = set(raw.loc[raw.station_code.isin(ecr_codes), "train_number"])
    r = raw[raw.train_number.isin(touch)].copy()
    r["zone"] = r.station_code.map(zone).fillna("?")
    r = r.sort_values(["train_number", "start_date", "seq"]).reset_index(drop=True)
    g = r.groupby(["train_number", "start_date"], sort=False)
    r["pz"] = g.zone.shift(1)
    r["pd"] = g.arrival_delay_min.shift(1)
    r["ps"] = g.seq.shift(1)
    r["gain"] = r.arrival_delay_min - r["pd"]
    ok = r.ps.notna() & (r.seq - r.ps == 1)
    inside = r[ok & (r.zone == "ECR") & (r.pz == "ECR")]
    enter = r[ok & (r.zone == "ECR") & (r.pz != "ECR")]
    leave = r[ok & (r.zone != "ECR") & (r.pz == "ECR")]
    runs = int(g.ngroups)
    first_ecr = r[r.zone == "ECR"].groupby(["train_number", "start_date"]).arrival_delay_min.first()
    last_ecr = r[r.zone == "ECR"].groupby(["train_number", "start_date"]).arrival_delay_min.last()
    n_inside = inside.groupby(["train_number", "start_date"]).gain.sum()
    res = {
        "runs_touching_ecr": len(first_ecr),
        "mean_delay_at_first_ecr_station": round(float(first_ecr.mean()), 1),
        "mean_delay_at_last_ecr_station": round(float(last_ecr.mean()), 1),
        "mean_net_change_inside_ecr_per_run": round(float(n_inside.mean()), 1),
        "pct_runs_losing_over_10_inside_ecr": round(float((n_inside > 10).mean() * 100), 1),
        "pct_runs_gaining_over_10_inside_ecr": round(float((n_inside < -10).mean() * 100), 1),
        "mean_gain_per_step": {"entering_ecr": round(float(enter.gain.mean()), 2), "inside_ecr": round(float(inside.gain.mean()), 2), "leaving_ecr": round(float(leave.gain.mean()), 2)},
    }
    by = enter.groupby("pz").agg(n=("gain", "size"), arrive=("arrival_delay_min", "mean"), prev=("pd", "mean"))
    res["inbound_from_zone"] = [{"zone": z, "n": int(x.n), "delay_before_entering": round(float(x.prev), 1), "delay_on_entering": round(float(x.arrive), 1)} for z, x in by.sort_values("n", ascending=False).head(8).iterrows() if x.n > 2000]
    res["runs_total_in_scope"] = runs
    return res


def risk_table(p: pd.DataFrame) -> dict:
    """What happens to a train's delay by the next stop, given the delay it has now (empirical, 2025 config). Used by the live tab."""
    q = p[(p.src == "y2025") & (p.gain.abs() < 240)].copy()
    edges = [-1e9, 0, 15, 30, 60, 120, 1e9]
    labels = ["early or on time", "0-15", "15-30", "30-60", "60-120", "over 120"]
    q["b"] = pd.cut(q.p_delay, edges, labels=labels, right=False)
    q["band"] = pd.cut(q.hour, [-1, 5, 17, 23], labels=["night", "day", "evening"])
    rows = []
    for b, g in q.groupby("b", observed=True):
        qs = g.gain.quantile([0.1, 0.5, 0.9]).round(1).tolist()
        rows.append({"delay_now": str(b), "n": len(g), "next_stop_change_p10": qs[0], "median": qs[1], "p90": qs[2], "pct_lose_5": round(float((g.gain > 5).mean() * 100), 1), "pct_lose_15": round(float((g.gain > 15).mean() * 100), 1)})
    return {"basis": "arrival-to-arrival change in delay between consecutive ECR stops, Feb 2025 - Feb 2026", "by_current_delay": rows}


def run(root: Path, out: Path) -> dict:
    from .hfdelays import stations

    st = stations(root)
    ecr = set(st.index[st.zone == "ECR"])
    names = st.station_name.str.title().to_dict()
    rng = np.random.default_rng(7)
    d = add_density(load_ecr(root, ecr))
    p = pairs(d)
    p = p[p.run_min < 600]
    y25 = p[p.src == "y2025"]
    cut = "2025-11"
    tests = {"same_source_Nov2025_Feb2026": y25[y25.month >= cut], "later_source_Oct_Dec_2026": p[p.src == "y2026"]}
    res = {
        "schema": "ecr-congestion/1",
        "provenance": "observed (community data, origin unverified); effects are associations",
        "window_min": WIN,
        "rows": len(d),
        "pairs": len(p),
        "density_effect": density_effect(y25, rng),
        "density_effect_2026": density_effect(p[p.src == "y2026"], rng),
        "stations": station_slopes(y25, names)[:40],
        "recovery": recovery_plan(y25, cut, tests, names),
        "forecast": forecast(p, cut),
        "imported_vs_generated": decompose(root, st),
        "risk_table": risk_table(y25),
        "caveats": [
            "Density counts other recorded trains within 10 minutes at the same station. The data keeps only clean passenger runs, so the true count (freight, locals, clean-run filter) is higher and the slope is an association with a partial count.",
            "Recovery allowance trades scheduled minutes for punctuality: trains arrive 'on time' because the timetable got longer. It adds no capacity and is no substitute for fixing the bottleneck.",
            "The recovery replay assumes trains lose and gain time as they did and do not drive differently with more allowance. Unvalidated.",
        ],
    }
    out.write_text(json.dumps(res, separators=(",", ":"), ensure_ascii=False, default=float), encoding="utf-8")
    return res
