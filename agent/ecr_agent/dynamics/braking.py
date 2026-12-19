"""Stopping distance with adhesion limit. Absolute numbers are placeholders; use the dry-vs-degraded ratio."""
from __future__ import annotations

from .adhesion import G


def stopping_distance_m(v_kmh: float, nominal_decel: float, buildup_s: float, mu: float, gradient_permille: float = 0.0, emergency: bool = False) -> dict:
    """Distance = v*t_buildup + v^2/(2a). Effective decel is limited by adhesion mu*g; gradient (+ uphill) adds g*grade."""
    v = v_kmh / 3.6
    a_adh = mu * G
    a = min(nominal_decel, a_adh) + G * gradient_permille / 1000
    a = max(a, 0.05)
    return {"distance_m": v * buildup_s + v * v / (2 * a), "decel_ms2": a, "adhesion_limited": nominal_decel > a_adh}
