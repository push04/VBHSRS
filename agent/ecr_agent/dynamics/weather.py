"""Weather source for the dynamics block: replay of real ERA5 (Open-Meteo) data for the same calendar hour of the latest year, else seasonal simulation."""
from __future__ import annotations

import logging
import math
from datetime import datetime
from pathlib import Path

log = logging.getLogger(__name__)
PARQUET = Path(__file__).resolve().parents[2] / "data" / "real" / "weather" / "era5_ecr_hourly.parquet"


def _simulated(station: str, now: datetime) -> dict:
    doy = now.timetuple().tm_yday
    winter = 0.5 + 0.5 * math.cos(2 * math.pi * (doy - 15) / 365)
    night = 1.0 if now.hour < 8 or now.hour >= 20 else 0.3
    fog = round(min(1, winter * night * 0.8), 2)
    return {"station": station, "temperature_2m": 12 + 20 * (1 - winter), "relative_humidity_2m": int(60 + 35 * winter * night),
            "dew_point_2m": 10 + 15 * (1 - winter) - 1, "precipitation": 0.0, "fog_risk": fog, "_src": "simulated"}


def observations(stations: list[str], now: datetime) -> tuple[list[dict], str, str]:
    """Return (rows, provenance, description). Replay uses the same month/day/hour in the latest full year on disk."""
    if PARQUET.exists():
        try:
            import pandas as pd
            df = pd.read_parquet(PARQUET)
            yr = int(df["time"].dt.year.max())
            m, d = (now.month, min(now.day, 28)) if (now.month == 2 and now.day == 29) else (now.month, now.day)
            t = pd.Timestamp(year=yr, month=m, day=d, hour=now.hour)
            rows = []
            for s in stations:
                r = df[(df["station"] == s) & (df["time"] == t)]
                if len(r):
                    rec = r.iloc[0].to_dict()
                    rec.pop("time", None)
                    rec["_src"] = "replay"
                    rows.append(rec)
            if rows:
                return rows, "replay", f"ERA5 via Open-Meteo, replayed from {t:%Y-%m-%d %H:00} (same calendar hour, latest year on disk)"
        except (OSError, ValueError, KeyError, ImportError) as e:  # fall back to the simulation; never break the snapshot
            log.warning("weather file unreadable (%s); using simulation", e)
    return [_simulated(s, now) for s in stations], "simulated", "Seasonal simulation (real weather file not present)"
