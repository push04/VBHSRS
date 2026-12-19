"""Station elevation (Open-Meteo elevation API, Copernicus DEM 90 m, CC BY 4.0) and its link to delay.

Elevation is a coarse 90 m grid value at the station's datameet coordinate, so it can be off by several metres.
It is a proxy for flood exposure and nothing more; no flood record is used here.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from scipy import stats

URL = "https://api.open-meteo.com/v1/elevation"


def fetch(points: list[tuple[float, float]]) -> list[float]:
    out: list[float] = []
    for i in range(0, len(points), 100):
        ch = points[i : i + 100]
        q = urllib.parse.urlencode({"latitude": ",".join(f"{p[0]:.4f}" for p in ch), "longitude": ",".join(f"{p[1]:.4f}" for p in ch)})
        with urllib.request.urlopen(URL + "?" + q, timeout=60) as r:
            out += json.load(r)["elevation"]
    return out


def run(base_path: Path, india_path: Path, cache: Path) -> dict:
    base = json.loads(base_path.read_text(encoding="utf-8"))
    st = base["stations"]
    ind = json.loads(india_path.read_text(encoding="utf-8"))
    pts = {s["code"]: (s["lat"], s["lon"]) for s in [*st, *ind["stations_ecr"]]}
    elev = json.loads(cache.read_text()) if cache.exists() else {}
    need = [c for c in pts if c not in elev]
    if need:
        elev.update(dict(zip(need, fetch([pts[c] for c in need]), strict=True)))
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(elev))
    for s in st:
        s["elev_m"] = round(elev[s["code"]])
    base["sources"] = [*base.get("sources", []), "Open-Meteo elevation API (Copernicus DEM GLO-90, CC BY 4.0)"] if not any("elevation" in x for x in base.get("sources", [])) else base["sources"]
    base_path.write_text(json.dumps(base, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")

    rows = [(elev[r["code"]], r["mean"], r["n"]) for r in ind["stations_ecr"] if r.get("code") in elev and r.get("n", 0) >= 100]
    res: dict = {"available": False}
    if len(rows) >= 20:
        e, d, n = (np.array(x, float) for x in zip(*rows, strict=True))
        rho, p = stats.spearmanr(e, d)
        edges = [0, 50, 70, 100, 200, 1e9]
        labels = ["<50 m", "50-70 m", "70-100 m", "100-200 m", ">200 m"]
        bins = []
        for lo, hi, lb in zip(edges[:-1], edges[1:], labels, strict=True):
            m = (e >= lo) & (e < hi)
            if m.sum() >= 3:
                bins.append({"band": lb, "stations": int(m.sum()), "mean_delay": round(float(np.average(d[m], weights=n[m])), 1)})
        res = {"available": True, "stations": len(rows), "spearman": round(float(rho), 2), "p": round(float(p), 3), "bands": bins}
    ind["terrain_effect"] = res
    india_path.write_text(json.dumps(ind, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    return res
