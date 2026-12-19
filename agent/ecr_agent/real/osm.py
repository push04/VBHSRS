"""Per-section track facts from OpenStreetMap railway ways (ODbL): number of parallel tracks and electrification along the straight chord between two stations.
Method: sample the chord every 1 km, snap each sample to the nearest OSM vertex (<= 1.5 km), then count lateral clusters of vertices within +-150 m along the local track direction.
It is an estimate from volunteer-mapped geometry. Quad lines, loops at stations and unmapped tracks all affect it."""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

KM_LAT = 111.2


def load(path: Path):
    ways = json.loads(path.read_text(encoding="utf-8"))["elements"]
    pts, way_idx, next_pt = [], [], []
    for wi, w in enumerate(ways):
        g = w.get("geometry") or []
        for i, p in enumerate(g):
            pts.append((p["lon"], p["lat"]))
            way_idx.append(wi)
            q = g[min(i + 1, len(g) - 1)] if i + 1 < len(g) else g[max(i - 1, 0)]
            next_pt.append((q["lon"], q["lat"]))
    return ways, np.array(pts), np.array(way_idx), np.array(next_pt)


def section_attrs(ways, pts, way_idx, nxt, a: tuple[float, float], b: tuple[float, float], gap_m: float = 2.5) -> dict:
    lat0 = (a[1] + b[1]) / 2
    kx = KM_LAT * math.cos(math.radians(lat0))
    xy = np.column_stack([(pts[:, 0]) * kx, pts[:, 1] * KM_LAT])
    tree = cKDTree(xy)
    ax, ay, bx, by = a[0] * kx, a[1] * KM_LAT, b[0] * kx, b[1] * KM_LAT
    L = math.hypot(bx - ax, by - ay)
    n = max(2, int(L))
    counts, elec, matched = [], [], 0
    for i in range(1, n):  # interior samples only: stations have yards and loops
        t = i / n
        sx, sy = ax + t * (bx - ax), ay + t * (by - ay)
        d, j = tree.query([sx, sy])
        if d > 1.5:
            continue
        matched += 1
        dx, dy = (nxt[j, 0] * kx - xy[j, 0]), (nxt[j, 1] * KM_LAT - xy[j, 1])
        nrm = math.hypot(dx, dy)
        if nrm < 1e-6:
            continue
        ux, uy = dx / nrm, dy / nrm
        near = tree.query_ball_point(xy[j], 0.25)
        rel = xy[near] - xy[j]
        along, perp = rel @ np.array([ux, uy]), rel @ np.array([-uy, ux])
        perp = np.sort(perp[np.abs(along) <= 0.15])
        if len(perp):
            counts.append(1 + int(np.sum(np.diff(perp) > gap_m / 1000)))
        e = ways[int(way_idx[j])]["tags"].get("electrified")
        elec.append(e == "contact_line")
    return {"chord_km": round(L, 1), "matched": round(matched / max(1, n - 1), 2), "tracks": int(np.median(counts)) if counts else None,
            "electrified": round(float(np.mean(elec)), 2) if elec else None}
