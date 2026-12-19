"""Wheel wear progression and remaining useful life (RUL). Model status: unvalidated.
RUL is only computed against limits that exist in limits.yaml; null limits raise LimitsUnavailable (no guessing)."""
from __future__ import annotations

import math
import random
from dataclasses import dataclass


class LimitsUnavailable(ValueError):
    """Raised when a controlling limit is null/unverified in config."""


@dataclass
class Rate:
    """Wear rate in mm per 1000 km with an uncertainty band (p10 <= p50 <= p90)."""
    p10: float
    p50: float
    p90: float


def conformal_halfwidth(residuals: list[float], alpha: float = 0.2) -> float:
    """Split-conformal half-width: the ceil((n+1)(1-alpha))/n quantile of absolute calibration residuals."""
    if not residuals:
        raise ValueError("need calibration residuals")
    r = sorted(abs(x) for x in residuals)
    k = min(len(r), math.ceil((len(r) + 1) * (1 - alpha)))
    return r[k - 1]


def require_limit(limits: dict, vehicle_class: str, key: str) -> float:
    lim = (limits.get(vehicle_class) or {}).get(key)
    if lim is None:
        raise LimitsUnavailable(f"{vehicle_class}.{key} is null in limits.yaml (VERIFY against IR manuals / RDSO drawing); refusing to compute RUL")
    return float(lim)


def rul_km(current_mm: float, limit_mm: float, rate: Rate, higher_is_worse: bool = False) -> dict:
    """Distance to limit for a parameter that wears down (diameter, flange thickness) at `rate` mm/1000 km.
    Returns p10/p50/p90 where p10 is the pessimistic (fast-wear) case. Never negative."""
    margin = (limit_mm - current_mm) if higher_is_worse else (current_mm - limit_mm)

    def km(r: float) -> float:
        return 0.0 if margin <= 0 else (math.inf if r <= 0 else margin / r * 1000)

    return {"rul_km_p10": km(rate.p90), "rul_km_p50": km(rate.p50), "rul_km_p90": km(rate.p10)}


def fit_rate(measurements: list[tuple[float, float]], resid_alpha: float = 0.2) -> Rate:
    """Least-squares wear rate from (km, value) pairs; band from conformal half-width on the fit residuals (in-sample, so slightly optimistic)."""
    n = len(measurements)
    if n < 3:
        raise ValueError("need at least 3 measurements")
    mx = sum(k for k, _ in measurements) / n
    my = sum(v for _, v in measurements) / n
    sxx = sum((k - mx) ** 2 for k, _ in measurements)
    if sxx == 0:
        raise ValueError("measurements need different mileages")
    slope = sum((k - mx) * (v - my) for k, v in measurements) / sxx          # mm per km (negative = wearing)
    res = [v - (my + slope * (k - mx)) for k, v in measurements]
    hw = conformal_halfwidth(res, resid_alpha)
    span = max(k for k, _ in measurements) - min(k for k, _ in measurements)
    d = hw / span if span else 0.0                                            # slope uncertainty proxy
    w = -slope * 1000
    return Rate(max(0.0, w - d * 1000), max(0.0, w), w + d * 1000)


def forecast_groups(groups: list[dict], limits: dict, vehicle_class: str) -> list[dict]:
    """groups: [{group, current_mm, rate: Rate}] for the diameter. Returns contract-shaped forecast rows."""
    lim = require_limit(limits, vehicle_class, "condemning_diameter_mm")
    out = []
    for g in groups:
        r = rul_km(g["current_mm"], lim, g["rate"])
        action = "change" if r["rul_km_p50"] == 0 else "turn" if r["rul_km_p10"] < 50_000 else "monitor"
        out.append({"group": g["group"], "parameter": "diameter", "current": g["current_mm"], "limit": lim, **{k: (None if math.isinf(v) else round(v)) for k, v in r.items()}, "action": action})
    return out


def synthetic_truth(n: int, seed: int, rate_true: float = 0.004) -> list[tuple[float, float]]:
    """Synthetic diameter history (mm vs km) with measurement noise, for tests only."""
    rng = random.Random(seed)
    return [(k, 900 - rate_true * k + rng.gauss(0, 0.15)) for k in sorted(rng.uniform(0, 100_000) for _ in range(n))]
