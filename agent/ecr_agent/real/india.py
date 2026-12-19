"""Real Indian train-delay analysis from the RSTGCN dataset (Chowdhury, Koley, Chakraborty, Ghosh; IIT Kharagpur / IIIT Bhubaneswar), September 2024.
Cite: K. Chowdhury et al., "RSTGCN: Railway-centric Spatio-Temporal Graph Convolutional Network for Train Delay Prediction", IEEE T-ITS (arXiv:2510.01262).
Released by the authors for research purposes (https://github.com/KoyenaChowdhury/RSTGCN); no licence file. Raw rows stay local; only aggregates are written for the dashboard.
Data caveats: one month; delays are clipped at 0 (early running is not visible); arrival and departure delay columns are identical; underlying source is a third-party running-status site."""
from __future__ import annotations

import json
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from scipy.stats import spearmanr

from . import osm as osm_mod

D = "rstgcn/x/Indian-Railway-Network-and-Delays"


def _minutes(s: pd.Series) -> pd.Series:
    t = pd.to_datetime(s, format="%I:%M %p", errors="coerce")
    return t.dt.hour * 60 + t.dt.minute


def load(real_dir: Path) -> tuple[pd.DataFrame, dict]:
    base = real_dir / D
    df = pd.read_csv(base / "train_routes_delays_Sep2024.csv")
    zones = json.loads((base / "stations_zones_mapping.json").read_text(encoding="utf-8"))
    df["zone"] = df.station.map(zones)
    df["day"] = pd.to_datetime(df["date"])
    df["delay"] = df["arr_delay"]  # dep_delay is identical in the file
    df["dep_min"] = _minutes(df["sch_dep"])
    df["arr_min"] = _minutes(df["sch_arr"])
    g = df.groupby(["train", "date"], sort=False)
    df["stop_idx"] = g.cumcount()
    df["next_station"] = g["station"].shift(-1)
    df["next_delay"] = g["delay"].shift(-1)
    df["next_arr_min"] = g["arr_min"].shift(-1)
    df["prev_delay"] = g["delay"].shift(1)
    df["run_min"] = (df.next_arr_min - df.dep_min) % 1440
    # calendar date of each passage: the run date plus one day each time the scheduled clock wraps past midnight
    wrap = (df.arr_min < g["arr_min"].shift(1)).astype(int)
    df["day_off"] = wrap.groupby([df["train"], df["date"]], sort=False).cumsum()
    df["when"] = df["day"] + pd.to_timedelta(df["day_off"], unit="D") + pd.to_timedelta((df["dep_min"].fillna(df["arr_min"]) // 60), unit="h")
    return df, zones


def _q(x, q):
    return round(float(np.quantile(x, q)), 1)


def zone_table(df: pd.DataFrame) -> list[dict]:
    out = []
    for z, g in df.dropna(subset=["zone"]).groupby("zone"):
        out.append({"zone": z, "records": len(g), "stations": int(g.station.nunique()), "mean": round(float(g.delay.mean()), 1), "median": _q(g.delay, .5), "p90": _q(g.delay, .9),
                    "pct_over_15": round(100 * float((g.delay > 15).mean()), 1), "pct_over_60": round(100 * float((g.delay > 60).mean()), 1)})
    return sorted(out, key=lambda r: -r["mean"])


def ecr_stations(df: pd.DataFrame, coords: dict, min_n: int = 150) -> list[dict]:
    e = df[df.zone == "ECR"]
    rows = []
    for st, g in e.groupby("station"):
        if len(g) < min_n or st not in coords:
            continue
        rows.append({"code": st, "name": coords[st][0], "lat": coords[st][1], "lon": coords[st][2], "n": len(g), "mean": round(float(g.delay.mean()), 1), "median": _q(g.delay, .5),
                     "p90": _q(g.delay, .9), "pct_over_15": round(100 * float((g.delay > 15).mean()), 1)})
    return sorted(rows, key=lambda r: -r["mean"])


def ecr_sections(df: pd.DataFrame, names: dict, coords: dict, min_n: int = 150) -> list[dict]:
    p = df[(df.zone == "ECR") & df.next_station.notna()].copy()
    p["z2"] = p.next_station.map(df.drop_duplicates("station").set_index("station").zone)
    p = p[p.z2 == "ECR"]
    p["inc"] = p.next_delay - p.delay
    p["a"], p["b"] = np.where(p.station < p.next_station, p.station, p.next_station), np.where(p.station < p.next_station, p.next_station, p.station)
    rows = []
    for (a, b), g in p.groupby(["a", "b"]):
        if len(g) < min_n:
            continue
        if a not in coords or b not in coords:
            continue
        rows.append({"a": a, "b": b, "ll": [[coords[a][1], coords[a][2]], [coords[b][1], coords[b][2]]], "from": names.get(a, a), "to": names.get(b, b), "n": len(g), "mean_added": round(float(g.inc.mean()), 2), "p90_added": _q(g.inc, .9),
                     "pct_lose_5": round(100 * float((g.inc > 5).mean()), 1), "pct_gain_5": round(100 * float((g.inc < -5).mean()), 1), "mean_run_min": round(float(g.run_min.mean()), 1), "per_day": round(len(g) / 30, 1)})
    return sorted(rows, key=lambda r: -r["mean_added"])


def add_osm_and_bottlenecks(sections: list[dict], coords: dict, real_dir: Path) -> dict:
    """Attach OSM track estimates to each section and relate observed delay added to observed trains per track per day."""
    path = real_dir / "osm" / "rail_ways.json"
    if not path.exists():
        return {"available": False}
    osm = osm_mod.load(path)
    for x in sections:
        a, b = coords[x["a"]], coords[x["b"]]
        x["osm"] = osm_mod.section_attrs(*osm, (a[2], a[1]), (b[2], b[1]))
        t = x["osm"]["tracks"]
        x["per_track_day"] = round(x["per_day"] / min(t, 4), 1) if t else None
    ok = [x for x in sections if x["per_track_day"] is not None and x["osm"]["matched"] >= 0.5]
    out = {"available": True, "sections_used": len(ok)}
    if len(ok) >= 10:
        r1 = spearmanr([x["per_track_day"] for x in ok], [x["mean_added"] for x in ok])
        r2 = spearmanr([x["per_day"] for x in ok], [x["mean_added"] for x in ok])
        out.update({"rho_trains_per_track_vs_delay_added": round(float(r1.statistic), 2), "p1": round(float(r1.pvalue), 3), "rho_trains_per_day_vs_delay_added": round(float(r2.statistic), 2), "p2": round(float(r2.pvalue), 3)})
    return out


def ecr_profiles(df: pd.DataFrame) -> dict:
    e = df[df.zone == "ECR"].dropna(subset=["dep_min"])
    by_hour = e.groupby((e.dep_min // 60).astype(int)).delay.mean().reindex(range(24)).round(1).fillna(0).tolist()
    by_day = e.groupby("date").delay.mean().round(1)
    return {"mean_delay_by_hour": by_hour, "mean_delay_by_day": {k: float(v) for k, v in by_day.items()}}


def weather_effect(df: pd.DataFrame, coords: dict, real_dir: Path) -> dict:
    """Does rain near the station raise delay? Delay minus the station's own mean, by rainfall in the 3 hours to the scheduled time at the nearest of six weather points (ERA5 via Open-Meteo)."""
    wp = real_dir / "weather" / "era5_ecr_hourly.parquet"
    if not wp.exists():
        return {"available": False}
    w = pd.read_parquet(wp)
    w = w[(w.time >= "2024-08-31") & (w.time < "2024-10-02")].copy()
    if w.empty:
        return {"available": False}
    pts = {"PNBE": "PNBE", "GAYA": "GAYA", "DHN": "DHN", "GMO": "GMO", "BJU": "BJU", "DDU": "MGS"}
    pc = {k: coords[v] for k, v in pts.items() if v in coords}
    w["rain3"] = w.groupby("station").precipitation.transform(lambda x: x.rolling(3, min_periods=1).sum())
    e = df[(df.zone == "ECR") & df.station.isin(coords)].copy()
    la = e.station.map(lambda c: coords[c][1]).to_numpy()
    lo = e.station.map(lambda c: coords[c][2]).to_numpy()
    names = list(pc)
    d = np.stack([np.hypot((lo - pc[n][2]) * np.cos(np.radians(25.5)), la - pc[n][1]) * 111.2 for n in names])
    e["wp"] = np.array(names)[d.argmin(axis=0)]
    e["wp_km"] = d.min(axis=0)
    e = e[e.wp_km <= 90].copy()
    e["hour"] = e["when"].dt.floor("h")
    j = e.merge(w[["station", "time", "rain3"]].rename(columns={"station": "wp", "time": "hour"}), on=["wp", "hour"], how="inner")
    j["excess"] = j.delay - j.groupby("station").delay.transform("mean")
    bins = [(-1, 0.05, "none"), (0.05, 1, "light (<1 mm / 3 h)"), (1, 5, "moderate (1-5 mm)"), (5, 1e9, "heavy (>5 mm)")]
    rows = []
    for lo_, hi_, lab in bins:
        g = j[(j.rain3 > lo_) & (j.rain3 <= hi_)]
        if len(g) >= 200:
            rows.append({"rain": lab, "n": int(len(g)), "mean_excess_delay": round(float(g.excess.mean()), 1), "ci95": round(float(1.96 * g.excess.std() / np.sqrt(len(g))), 1), "mean_delay": round(float(g.delay.mean()), 1)})
    dd = j.groupby(j["when"].dt.date).agg(rain=("rain3", "mean"), delay=("delay", "mean"))
    rho = spearmanr(dd.rain, dd.delay) if len(dd) > 10 else None
    return {"available": True, "passages": int(len(j)), "within_km": 90, "bins": rows, "daily_rho_rain_vs_mean_delay": round(float(rho.statistic), 2) if rho else None, "daily_p": round(float(rho.pvalue), 3) if rho else None, "days": int(len(dd))}


def forecast(df: pd.DataFrame, split: str = "2024-09-22") -> dict:
    """Predict the delay at the next stop from the current one. Time split by day; baselines: carry-forward and the next station's training-period mean."""
    d = df.dropna(subset=["next_delay", "run_min", "dep_min"]).copy()
    tr, te = d[d.day < split], d[d.day >= split]
    st_mean = tr.groupby("next_station").next_delay.mean()
    gm = float(tr.next_delay.mean())

    def feats(x: pd.DataFrame) -> pd.DataFrame:
        return pd.DataFrame({"d0": x.delay, "d_prev": x.prev_delay.fillna(0), "run": x.run_min, "hour": (x.dep_min // 60), "dow": x.day.dt.dayofweek, "idx": x.stop_idx,
                             "next_mean": x.next_station.map(st_mean).fillna(gm), "cur_mean": x.station.map(st_mean).fillna(gm)})
    m = lgb.LGBMRegressor(objective="l1", n_estimators=400, learning_rate=0.05, num_leaves=63, subsample=0.8, subsample_freq=1, colsample_bytree=0.9, verbose=-1)
    m.fit(feats(tr), tr.next_delay)

    def mae(y, p):
        return round(float(np.mean(np.abs(y - p))), 3)
    res = {"train_rows": len(tr), "test_rows": len(te), "train_days": "2024-09-01..21", "test_days": "2024-09-22..30"}
    for name, sub in (("all_zones", te), ("ECR_next_stop", te[te.next_station.map(df.drop_duplicates("station").set_index("station").zone) == "ECR"])):
        p = m.predict(feats(sub))
        res[name] = {"rows": len(sub), "mae_lightgbm": mae(sub.next_delay, p), "mae_carry_forward": mae(sub.next_delay, sub.delay), "mae_station_mean": mae(sub.next_delay, sub.next_station.map(st_mean).fillna(gm)),
                     "improvement_vs_carry_forward_pct": round(100 * (1 - mae(sub.next_delay, p) / mae(sub.next_delay, sub.delay)), 1)}
    res["top_features"] = sorted(zip(m.feature_name_, [int(i) for i in m.feature_importances_], strict=True), key=lambda t: -t[1])[:5]
    return res


def run(real_dir: Path) -> dict:
    df, _zones = load(real_dir)
    st = json.loads((real_dir / "datameet" / "stations.json").read_text(encoding="utf-8"))["features"]
    coords = {f["properties"]["code"]: (f["properties"]["name"].title(), f["geometry"]["coordinates"][1], f["geometry"]["coordinates"][0]) for f in st if f.get("geometry") and f["geometry"].get("coordinates")}
    names = {k: v[0] for k, v in coords.items()}
    zt = zone_table(df)
    e = df[df.zone == "ECR"]
    secs = ecr_sections(df, names, coords)
    bott = add_osm_and_bottlenecks(secs, coords, real_dir)
    return {"schema": "ecr-real-india/1", "provenance": "observed", "period": "2024-09-01 to 2024-09-30", "records": len(df), "trains": int(df.train.nunique()), "stations": int(df.station.nunique()),
            "source": {"name": "RSTGCN Indian Railway Network and Delays (Chowdhury, Koley, Chakraborty, Ghosh)", "url": "https://github.com/KoyenaChowdhury/RSTGCN", "paper": "https://arxiv.org/abs/2510.01262",
                       "licence": "CC BY-SA 4.0 per the IIT Kharagpur DataHub listing (https://datahubkgp.org/datasets/79deb8a0a7d361bb4f27); the GitHub repository states no licence. Aggregates here are derived under the same terms: attribute and share alike."},
            "ecr": {"records": len(e), "stations": int(e.station.nunique()), "mean": round(float(e.delay.mean()), 1), "median": _q(e.delay, .5), "p90": _q(e.delay, .9),
                    "pct_over_15": round(100 * float((e.delay > 15).mean()), 1)}, "zones": zt, "stations_ecr": ecr_stations(df, coords)[:80], "sections_ecr": secs[:60], "bottleneck_stats": bott,
            "profiles": ecr_profiles(df), "weather_effect": weather_effect(df, coords, real_dir), "forecast": forecast(df),
            "caveats": ["One month (September 2024, monsoon); not representative of other seasons.", "Delay is clipped at 0, so early running and recovery below schedule are invisible.", "Arrival and departure delay columns are identical in the file.",
                        "Records are long-distance trains at stations of a zone, not the punctuality of trains operated by that zone.", "Source is a third-party running-status website; data quality is unverified against railway records."]}


def main(real_dir: Path, out: Path) -> None:
    r = run(real_dir)
    out.write_text(json.dumps(r, indent=1), encoding="utf-8")
    print(f"wrote {out}")
    print(r["ecr"], r["forecast"])
