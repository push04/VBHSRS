"""Builds ecr/data/real_base.json from the datameet/railways public dataset (CC0, about 2016):
ECR-zone train routes (straight chords between stations, not surveyed track), the stations those trains call at,
and the scheduled-stop profile per station. Everything is as published; nothing is simulated."""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

BBOX = (82.0, 22.3, 88.6, 27.9)  # lon_min, lat_min, lon_max, lat_max: generous box around ECR; used only to clip the map


def _inside(p) -> bool:
    return BBOX[0] <= p[0] <= BBOX[2] and BBOX[1] <= p[1] <= BBOX[3]


def _hour(t: str | None) -> int | None:
    if not t or t == "None" or ":" not in t:
        return None
    return int(t.split(":")[0]) % 24


def build(real_dir: Path, top_n: int = 260) -> dict:
    dm = real_dir / "datameet"
    trains = json.loads((dm / "trains.json").read_text(encoding="utf-8"))["features"]
    ecr = [t for t in trains if t["properties"].get("zone") == "ECR" and t.get("geometry")]
    ecr_nums = {t["properties"]["number"] for t in ecr}

    routes, seen = [], set()
    for t in ecr:
        seg: list = []
        for p in t["geometry"]["coordinates"]:
            if _inside(p):
                seg.append([round(p[0], 4), round(p[1], 4)])
            else:
                if len(seg) > 1:
                    routes.append(seg)
                seg = []
        if len(seg) > 1:
            routes.append(seg)
    uniq = []
    for r in routes:  # drop duplicate chords shared by many trains
        key = tuple(map(tuple, r))
        if key not in seen:
            seen.add(key)
            uniq.append(r)

    st = json.loads((dm / "stations.json").read_text(encoding="utf-8"))["features"]
    coords = {f["properties"]["code"]: (f["properties"]["name"], f["geometry"]["coordinates"]) for f in st if f.get("geometry") and f["geometry"].get("coordinates")}

    sch = json.loads((dm / "schedules.json").read_text(encoding="utf-8"))
    on_ecr_route = {r["station_code"] for r in sch if r["train_number"] in ecr_nums}
    trains_at: dict[str, set] = defaultdict(set)
    ecr_trains_at: dict[str, set] = defaultdict(set)
    hourly: dict[str, list[int]] = defaultdict(lambda: [0] * 24)
    for r in sch:
        c = r["station_code"]
        if c not in on_ecr_route:
            continue
        trains_at[c].add(r["train_number"])
        if r["train_number"] in ecr_nums:
            ecr_trains_at[c].add(r["train_number"])
        for k in ("arrival", "departure"):
            h = _hour(r.get(k))
            if h is not None:
                hourly[c][h] += 1

    rows = []
    for c in on_ecr_route:
        if c not in coords or not _inside(coords[c][1]):
            continue
        name, (lon, lat) = coords[c]
        rows.append({"code": c, "name": name.title(), "lat": round(lat, 4), "lon": round(lon, 4), "trains": len(trains_at[c]),
                     "ecr_trains": len(ecr_trains_at[c]), "hourly": hourly[c]})
    rows = [r for r in rows if r["ecr_trains"] > 0]
    rows.sort(key=lambda r: (-r["ecr_trains"], -r["trains"]))
    return {"schema": "ecr-real-base/1", "provenance": "observed", "as_of": "about 2016",
            "sources": [{"name": "datameet/railways (stations, trains, schedules)", "licence": "CC0", "url": "https://github.com/datameet/railways"}],
            "notes": ["Timetable data is about 2016 and the zone tag marks 258 trains as ECR. Counts are distinct train numbers calling at the station on any day.",
                      "Route lines join consecutive stations with straight chords; they are not surveyed track.",
                      "Stations are those on ECR-zone train routes inside a bounding box; the dataset has gaps and renamed stations."],
            "stations": rows[:top_n], "routes": uniq, "totals": {"ecr_trains": len(ecr), "stations_on_routes": len(rows)}}
