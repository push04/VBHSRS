"""Wheel-rail contact physics ported from the RS-HSRA lab (learn/assets/rail.js and index.html).
Simplified and NOT validated against measured profiles. Parity with the JS is enforced by tests/test_parity.py."""
from __future__ import annotations

import math

MODEL_STATUS = "unvalidated"


def hertz_g(rw: float) -> float:
    """Esveld contact compliance coefficient, wheel radius rw in m."""
    return 4.57e-8 * rw ** -0.149


def hertz_force(delta: float, rw: float) -> float:
    return 0.0 if delta <= 0 else (delta / hertz_g(rw)) ** 1.5


def hertz_stiffness(p: float, rw: float) -> float:
    return 1.5 * max(p, 1.0) ** (1 / 3) / hertz_g(rw)


def hertz_ellipse(q: float, r1: float, r2: float, r3: float, e: float = 210e9, nu: float = 0.3) -> dict:
    """Elliptic Hertz contact (Hamrock-Dowson style). q N, r1 wheel rolling radius, r2 transverse (inf = cone), r3 rail crown radius."""
    es = e / (2 * (1 - nu * nu))
    kx = 1 / r1
    ky = (0.0 if math.isinf(r2) else 1 / r2) + 1 / r3
    rr = ky / kx
    k = max(rr, 1e-6) ** (2 / math.pi)
    ecc = 1 + 0.5968 / rr
    rred = 1 / (kx + ky)
    ep = 2 * es
    dy = 2 * (6 * k * k * ecc * q * rred / (math.pi * ep)) ** (1 / 3)
    dx = 2 * (6 * ecc * q * rred / (math.pi * k * ep)) ** (1 / 3)
    a, b = dx / 2, dy / 2
    return {"a": a, "b": b, "p0": 3 * q / (2 * math.pi * a * b), "Es": es}


_KX = [0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 5, 10]
_KY = [2.69, 2.78, 2.88, 3.04, 3.20, 3.51, 3.99, 4.56, 5.35, 6.60, 8.61]


def interp(xs: list[float], ys: list[float], x: float) -> float:
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    lo, hi = 0, len(xs) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if xs[m] > x:
            hi = m
        else:
            lo = m
    return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo])


def kalker_c11(ab: float) -> float:
    return interp(_KX, _KY, ab)


def polach(s: float, v: float, p: dict) -> float:
    """Polach tangential force for creepage s at speed v (m/s). p keys: Q,G,a,b,C,mu0,A,B and optional kA,kS."""
    a_s = abs(s)
    if a_s < 1e-12:
        return 0.0
    w = a_s * v
    mu = p["mu0"] * ((1 - p["A"]) * math.exp(-p["B"] * w) + p["A"])
    ka = p.get("kA", 1.0)
    ks = p.get("kS", 0.4)
    eps = 0.25 * p["G"] * math.pi * p["a"] * p["b"] * p["C"] / (p["Q"] * mu) * a_s
    f = 2 * p["Q"] * mu / math.pi * (ka * eps / (1 + ka * ka * eps * eps) + math.atan(ks * eps))
    return math.copysign(f, s)


def curtius_kniffler(v_kmh: float) -> float:
    return 7.5 / (v_kmh + 44) + 0.161


def archard_wear_rate(v: float, tgamma: float, hardness: float, rail_hard: float, kwear: float) -> float:
    """Wear rate (mm^3/km per the lab's units) from the T-gamma index; mirrors wearAt in index.html (buildRWCharts)."""
    hc = 2 * hardness * rail_hard / (hardness + rail_hard)
    return (kwear * 1e-4 * tgamma / (hc * 9.8e6)) * (1000 / v) * 1e9 if v > 0.5 else 0.0


def klingel_vc(conicity: float, yaw_mnm: float, wheel_mm: float) -> float:
    """Simplified hunting critical speed (km/h) as used in the lab page: Klingel wavelength times yaw-stiffness frequency."""
    rw = wheel_mm / 2000
    lk = 2 * math.pi * math.sqrt(rw * 0.7175 / conicity)
    fy = math.sqrt(yaw_mnm * 1e6 / 1800) / (2 * math.pi)
    return lk * fy * 3.6
