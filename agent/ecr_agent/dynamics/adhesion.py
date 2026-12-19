"""Rail adhesion from weather and slide (WSP activation) probability. Status: unvalidated, parameters are assumptions."""
from __future__ import annotations

import math

from ..physics.contact import curtius_kniffler

G = 9.81


def classify(row: dict, p: dict) -> str:
    """Rail-surface condition from one weather observation (temperature_2m, relative_humidity_2m, dew_point_2m, precipitation, fog_risk)."""
    rh, t, dp = row["relative_humidity_2m"], row["temperature_2m"], row["dew_point_2m"]
    if row.get("precipitation", 0) >= p["wet_precip_mm_h"]:
        return "wet"
    if row.get("fog_risk", 0) >= p["fog_risk_threshold"] or (rh >= p["dew_rh_pct"] and (t - dp) <= p["dew_spread_c"]):
        return "dew_or_fog"
    if rh >= p["damp_rh_pct"]:
        return "damp"
    return "dry"


def mu_available(v_kmh: float, condition: str, p: dict) -> float:
    """Available adhesion coefficient = dry Curtius-Kniffler x condition factor."""
    return curtius_kniffler(v_kmh) * p["condition_factor"][condition]


def slide_probability(decel_demand_ms2: float, mu: float, w: dict) -> float:
    """Probability the braking demand exceeds adhesion enough to trigger WSP/slide, via a logistic in adhesion utilisation u = a/(mu*g)."""
    u = decel_demand_ms2 / (mu * G)
    return 1 / (1 + math.exp(-w["logistic_slope"] * (u - w["logistic_midpoint"])))
