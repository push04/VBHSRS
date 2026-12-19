"""Ingest and analyse REAL open data (non-Indian): Rijden de Treinen services and disruptions (CC BY 4.0) and FRA Form 54 (US public domain).
Used to validate pipelines and to fit generic delay/duration shapes. NOT ECR data and not evidence about ECR assets."""
from __future__ import annotations

import glob
from pathlib import Path

import numpy as np
import pandas as pd

ATTRIBUTION = "Source: Rijden de Treinen (rijdendetreinen.nl), licence CC BY 4.0; FRA Form 54, U.S. Government work (public domain)."


def ingest_services(real: Path, out: Path) -> dict:
    """Aggregate every stop record to station-hour: stops, mean/p90 arrival delay, share >= 3 min late, cancellations."""
    parts = []
    rows = 0
    for f in sorted(glob.glob(str(real / "rdt_services" / "services-*.csv.gz"))):
        d = pd.read_csv(f, engine="pyarrow", usecols=["Service:Type", "Stop:Station code", "Stop:Arrival time", "Stop:Arrival delay", "Stop:Arrival cancelled", "Stop:Departure time", "Stop:Departure delay"])
        d.columns = ["stype", "station", "arr_time", "arr_delay", "arr_cancel", "dep_time", "dep_delay"]
        rows += len(d)
        t = pd.to_datetime(d.arr_time.fillna(d.dep_time), utc=True, errors="coerce")
        d["hour"] = t.dt.floor("h").dt.tz_convert("Europe/Amsterdam").dt.tz_localize(None)
        d["delay"] = d.arr_delay.fillna(d.dep_delay)
        d["late3"] = d.delay >= 3
        d["arr_cancel"] = d.arr_cancel.astype(str).str.lower().eq("true").astype(int)
        g = d.dropna(subset=["hour", "delay"]).groupby(["station", "hour"]).agg(stops=("delay", "size"), mean_delay=("delay", "mean"), late3=("late3", "mean"), cancelled=("arr_cancel", "sum")).reset_index()
        parts.append(g)
        print(f"{Path(f).name}: {len(d):,} stop records", flush=True)
    H = pd.concat(parts).groupby(["station", "hour"], as_index=False).agg(stops=("stops", "sum"), mean_delay=("mean_delay", "mean"), late3=("late3", "mean"), cancelled=("cancelled", "sum"))
    out.mkdir(parents=True, exist_ok=True)
    H.to_parquet(out / "rdt_station_hour.parquet", index=False)
    return {"stop_records": rows, "station_hours": len(H), "stations": int(H.station.nunique()), "from": str(H.hour.min()), "to": str(H.hour.max())}


def disruption_shapes(real: Path) -> pd.DataFrame:
    """Lognormal fit of disruption duration per cause group (real Dutch data; a generic shape reference, not ECR calibration)."""
    D = pd.concat([pd.read_csv(f) for f in sorted(glob.glob(str(real / "rdt_disruptions" / "disruptions-*.csv")))], ignore_index=True)
    D = D[D.duration_minutes > 0]
    rows = []
    for (grp, cause), g in D.groupby(["cause_group", "statistical_cause_en"]):
        if len(g) < 30:
            continue
        x = np.log(g.duration_minutes.to_numpy(float))
        rows.append({"cause_group": grp, "cause": cause, "n": len(g), "median_min": round(float(np.exp(x.mean())), 1), "mean_min": round(float(g.duration_minutes.mean()), 1),
                     "p90_min": round(float(g.duration_minutes.quantile(0.9)), 1), "ln_mu": round(float(x.mean()), 3), "ln_sigma": round(float(x.std()), 3)})
    return pd.DataFrame(rows).sort_values("n", ascending=False)


def monthly_disruptions(real: Path) -> pd.DataFrame:
    D = pd.concat([pd.read_csv(f) for f in sorted(glob.glob(str(real / "rdt_disruptions" / "disruptions-*.csv")))], ignore_index=True)
    D["month"] = pd.to_datetime(D.start_time).dt.month
    return D.pivot_table(index="month", columns="cause_group", values="rdt_id", aggfunc="count", fill_value=0)


def delay_forecast_real(parquet: Path, top: int = 40) -> dict:
    """Next-hour mean arrival delay per station on REAL data: LightGBM vs carrying the current delay forward. Time split, no leakage."""
    import lightgbm as lgb
    from sklearn.metrics import mean_absolute_error
    H = pd.read_parquet(parquet)
    H = H[(H.hour >= "2023-09-01") & (H.hour < "2024-03-01")]            # drop a few stray rows outside the downloaded months
    keep = H.groupby("station").stops.sum().nlargest(top).index
    H = H[H.station.isin(keep)].sort_values(["station", "hour"]).copy()
    full = pd.MultiIndex.from_product([keep, pd.date_range(H.hour.min(), H.hour.max(), freq="h")], names=["station", "hour"])
    H = H.set_index(["station", "hour"]).reindex(full).reset_index()
    H[["stops", "cancelled"]] = H[["stops", "cancelled"]].fillna(0)
    g = H.groupby("station")
    H["cur"] = H.mean_delay
    H["lag1"], H["lag24"], H["lag168"] = g.mean_delay.shift(1), g.mean_delay.shift(24), g.mean_delay.shift(168)
    H["roll6"] = g.mean_delay.transform(lambda s: s.shift(1).rolling(6, min_periods=3).mean())
    H["target"] = g.mean_delay.shift(-1)
    H["stops_next"] = g.stops.shift(-1)                       # next hour's planned volume is known from the timetable
    H["hod"], H["dow"] = H.hour.dt.hour, H.hour.dt.dayofweek
    H["st"] = H.station.astype("category").cat.codes
    H = H.dropna(subset=["cur", "target", "lag24"])
    cut = H.hour.quantile([0.6, 0.8])
    feats = ["cur", "lag1", "lag24", "lag168", "roll6", "stops", "stops_next", "cancelled", "late3", "hod", "dow", "st"]
    tr, te = H[H.hour < cut.iloc[0]], H[H.hour >= cut.iloc[1]]
    m = lgb.LGBMRegressor(n_estimators=400, learning_rate=0.05, num_leaves=63, subsample=0.8, subsample_freq=1, verbose=-1, random_state=1).fit(tr[feats], tr.target)
    p = m.predict(te[feats])
    a, b = mean_absolute_error(te.target, p), mean_absolute_error(te.target, te.cur)
    return {"stations": len(keep), "train_rows": len(tr), "test_rows": len(te), "test_from": str(te.hour.min()), "mae_lightgbm_min": round(a, 3), "mae_carry_forward_min": round(b, 3), "improvement_pct": round(100 * (b - a) / b, 1)}


def fra_mechanical_causes(csv: Path, since: int = 2010) -> pd.DataFrame:
    """Mechanical/electrical primary causes (FRA E-codes) since `since`: counts, mean speed, mean reported damage. US data, mostly freight."""
    F = pd.read_csv(csv, low_memory=False, usecols=["year", "primaryaccidentcausecode", "primaryaccidentcause", "trainspeed", "totaldamagecost"])
    F = F[(F.year >= since) & F.primaryaccidentcausecode.fillna("").str.upper().str.startswith("E")]
    F["wheel_brake_bearing"] = F.primaryaccidentcause.fillna("").str.contains("wheel|brake|bearing|journal|axle|flange|tread|rim", case=False)
    g = F.groupby(["primaryaccidentcausecode", "primaryaccidentcause"]).agg(n=("year", "size"), wheel_brake_bearing=("wheel_brake_bearing", "first"), mean_speed_mph=("trainspeed", "mean"), mean_damage_usd=("totaldamagecost", "mean")).reset_index()
    return g.sort_values("n", ascending=False).round(1)
