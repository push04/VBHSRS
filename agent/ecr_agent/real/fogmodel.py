"""Fog probability model fitted on real data: ERA5 model weather (inputs) against observed airport visibility below 1 km (target), Patna and Gaya, 2015-2025.
A plain logistic regression so the dashboard can run it in the browser. Time split: fit 2015-2022, test 2023-2025. Not validated for stations away from these two airports."""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    precision_recall_curve,
    roc_auc_score,
)
from sklearn.preprocessing import StandardScaler

from .fogcheck import PAIRS

FEATURES = ["rh", "spread", "wind", "cloud", "temp", "rain", "hs", "hc", "ms", "mc"]


def features(rh, spread, wind, cloud, temp, rain, hour: int, month: int) -> list[float]:
    return [rh, spread, wind, cloud, temp, rain, math.sin(2 * math.pi * hour / 24), math.cos(2 * math.pi * hour / 24), math.sin(2 * math.pi * month / 12), math.cos(2 * math.pi * month / 12)]


def dataset(real_dir: Path) -> pd.DataFrame:
    m = pd.read_parquet(real_dir / "visibility" / "metar_visibility.parquet").dropna(subset=["vis_m"])
    era = pd.read_parquet(real_dir / "weather" / "era5_ecr_hourly.parquet")
    out = []
    for st, es in PAIRS.items():
        g = m[m.station == st].copy()
        g["hour"] = (g.valid + pd.Timedelta(hours=5, minutes=30)).dt.floor("h")
        g = g.groupby("hour").vis_m.min().rename("vis").reset_index()
        out.append(era[era.station == es].rename(columns={"time": "hour"}).merge(g, on="hour"))
    d = pd.concat(out).sort_values("hour").reset_index(drop=True)
    d["spread"] = d.temperature_2m - d.dew_point_2m
    return d


def matrix(d: pd.DataFrame) -> np.ndarray:
    h, mo = d.hour.dt.hour, d.hour.dt.month
    return np.array([features(r.relative_humidity_2m, r.spread, r.wind_speed_10m, r.cloud_cover, r.temperature_2m, r.precipitation, int(a), int(b)) for r, a, b in zip(d.itertuples(), h, mo, strict=True)])


def fit(real_dir: Path, split: str = "2023-01-01") -> dict:
    d = dataset(real_dir)
    X, y = matrix(d), (d.vis < 1000).astype(int).to_numpy()
    tr, te = (d.hour < split).to_numpy(), (d.hour >= split).to_numpy()
    sc = StandardScaler().fit(X[tr])
    lr = LogisticRegression(max_iter=3000).fit(sc.transform(X[tr]), y[tr])
    coef = lr.coef_[0] / sc.scale_
    icpt = float(lr.intercept_[0] - np.sum(lr.coef_[0] * sc.mean_ / sc.scale_))
    p_tr = 1 / (1 + np.exp(-(X[tr] @ coef + icpt)))
    pr, rc, th = precision_recall_curve(y[tr], p_tr)
    f1 = 2 * pr * rc / np.maximum(pr + rc, 1e-9)
    thr = float(th[int(np.argmax(f1[:-1]))])
    p_te = 1 / (1 + np.exp(-(X[te] @ coef + icpt)))
    flag = p_te >= thr
    tp, fp, fn = int((flag & (y[te] == 1)).sum()), int((flag & (y[te] == 0)).sum()), int((~flag & (y[te] == 1)).sum())
    base = d[te].fog_risk
    sample = [features(95, 0.8, 3, 90, 9, 0, 7, 1), features(60, 8, 12, 10, 25, 0, 14, 6), features(88, 2.5, 5, 60, 12, 0, 6, 12)]
    return {"schema": "ecr-fog-model/1", "provenance": "observed", "features": FEATURES, "coef": [float(c) for c in coef], "intercept": icpt, "threshold": thr,
            "data": {"airports": list(PAIRS), "hours": len(d), "fit_until": split, "fit_hours": int(tr.sum()), "test_hours": int(te.sum()), "test_fog_rate": round(float(y[te].mean()), 4)},
            "test": {"auc": round(float(roc_auc_score(y[te], p_te)), 3), "average_precision": round(float(average_precision_score(y[te], p_te)), 3), "precision": round(tp / max(1, tp + fp), 3),
                     "recall": round(tp / max(1, tp + fn), 3), "heuristic_auc": round(float(roc_auc_score(y[te], base)), 3)},
            "check": [{"x": x, "p": float(1 / (1 + math.exp(-(np.dot(coef, x) + icpt))))} for x in sample],
            "notes": ["Target: airport visibility below 1000 m (METAR). Inputs: model weather at the nearest ERA5 point.", "Fitted on Patna and Gaya only; applying it elsewhere in ECR is an extrapolation.", "Threshold maximises F1 on the fit years."]}


def main(real_dir: Path, out: Path) -> None:
    r = fit(real_dir)
    out.write_text(json.dumps(r, indent=1), encoding="utf-8")
    print(f"wrote {out}\n{r['data']}\n{r['test']}")
