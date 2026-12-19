"""Builds ecr/data/real_base.json from the datameet/railways public dataset (CC0, about 2016):
ECR-zone train routes (straight chords between stations, not surveyed track), the stations those trains call at,
and the scheduled-stop profile per station. Everything is as published; nothing is simulated."""
from __future__ import annotations

import json
from collections import defaultdict
from itertools import pairwise
from pathlib import Path

from . import osm as osm_mod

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

    # scheduled movements between consecutive stops, per undirected station pair (distinct train numbers, any day)
    by_train: dict[str, list] = defaultdict(list)
    for r in sch:
        by_train[r["train_number"]].append(r)
    pair_trains: dict[tuple[str, str], set] = defaultdict(set)
    pair_hours: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0] * 24)
    for tn, stops in by_train.items():
        stops.sort(key=lambda r: r["id"])
        for a, b in pairwise(stops):
            ca, cb = a["station_code"], b["station_code"]
            if ca == cb or ca not in coords or cb not in coords or not _inside(coords[ca][1]) or not _inside(coords[cb][1]):
                continue
            k = (ca, cb) if ca < cb else (cb, ca)
            if tn in pair_trains[k]:
                continue
            pair_trains[k].add(tn)
            hh = _hour(a.get("departure")) if _hour(a.get("departure")) is not None else _hour(a.get("arrival"))
            if hh is not None:
                pair_hours[k][hh] += 1

    rows = []
    for c in on_ecr_route:
        if c not in coords or not _inside(coords[c][1]):
            continue
        name, (lon, lat) = coords[c]
        rows.append({"code": c, "name": name.title(), "lat": round(lat, 4), "lon": round(lon, 4), "trains": len(trains_at[c]),
                     "ecr_trains": len(ecr_trains_at[c]), "hourly": hourly[c]})
    rows = [r for r in rows if r["ecr_trains"] > 0]
    rows.sort(key=lambda r: (-r["ecr_trains"], -r["trains"]))
    keep = {r["code"] for r in rows[:top_n]}
    osm_path = real_dir / "osm" / "rail_ways.json"
    osm = osm_mod.load(osm_path) if osm_path.exists() else None
    pos = {r["code"]: (r["lon"], r["lat"]) for r in rows}
    secs = []
    for (ca, cb), tr in pair_trains.items():
        if ca in keep and cb in keep:
            hr = pair_hours[(ca, cb)]
            pk = max(range(24), key=lambda i: hr[i])
            sec = {"a": ca, "b": cb, "trains": len(tr), "peak_hour": pk, "peak_trains": hr[pk], "hourly": hr}
            if osm:
                sec["osm"] = osm_mod.section_attrs(*osm, pos[ca], pos[cb])
            secs.append(sec)
    secs.sort(key=lambda x: -x["trains"])
    secs = secs[:600]
    return {"schema": "ecr-real-base/1", "provenance": "observed", "as_of": "about 2016",
            "sources": [{"name": "datameet/railways (stations, trains, schedules)", "licence": "CC0", "url": "https://github.com/datameet/railways"}],
            "notes": ["Timetable data is about 2016 and the zone tag marks 258 trains as ECR. Counts are distinct train numbers calling at the station on any day.",
                      "Route lines join consecutive stations with straight chords; they are not surveyed track.",
                      "Stations are those on ECR-zone train routes inside a bounding box; the dataset has gaps and renamed stations.",
                      "Section traffic counts distinct trains moving between consecutive stops of the timetable. Express trains skip stops, so long chords overlap shorter ones; line capacity is not in the data, so no utilisation percentage is computed."],
            "stations": rows[:top_n], "routes": uniq, "sections": secs, "totals": {"ecr_trains": len(ecr), "stations_on_routes": len(rows)}}
