"""Hunting margin from wear-dependent conicity (simplified Klingel). Status: unvalidated."""
from __future__ import annotations

from ..physics.contact import klingel_vc


def conicity(wear_mm: float, p: dict) -> float:
    return p["conicity_new"] + p["conicity_per_mm_wear"] * max(0.0, wear_mm)


def hunting_margin(wear_mm: float, vehicle: str, p: dict) -> dict:
    c = conicity(wear_mm, p)
    vc = klingel_vc(c, p["yaw_stiffness_mnm"], p["wheel_mm"])
    vmax = p["max_speed_kmh"].get(vehicle, 100)
    return {"conicity": round(c, 3), "critical_kmh": round(vc, 1), "max_kmh": vmax, "margin": round(vc / vmax - 1, 3)}
