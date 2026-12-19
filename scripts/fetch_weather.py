"""Hourly ERA5 reanalysis via Open-Meteo archive API for ECR locations (CC BY 4.0, free non-commercial tier). Attribution: Open-Meteo.com / ERA5 (Copernicus)."""
import json, time, urllib.request, urllib.parse
from pathlib import Path
import pandas as pd

root = Path(__file__).resolve().parents[1] / "agent" / "data" / "real"
feat = json.load(open(root / "datameet" / "stations.json", encoding="utf-8"))["features"]
st = {f["properties"]["code"]: {"lon": f["geometry"]["coordinates"][0], "lat": f["geometry"]["coordinates"][1]} for f in feat if f.get("geometry")}
pts = {"PNBE": st["PNBE"], "GAYA": st["GAYA"], "DHN": st["DHN"], "GMO": st["GMO"], "BJU": st["BJU"], "DDU": st["MGS"]}   # MGS = Mughal Sarai, today's DDU
out = root / "weather"; out.mkdir(exist_ok=True)
H = "temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,cloud_cover,wind_speed_10m"
frames = []
for code, p in pts.items():
    q = urllib.parse.urlencode({"latitude": p["lat"], "longitude": p["lon"], "start_date": "2015-01-01", "end_date": "2025-12-31", "hourly": H, "timezone": "Asia/Kolkata"})
    req = urllib.request.Request("https://archive-api.open-meteo.com/v1/archive?" + q, headers={"User-Agent": "ecr-opt-research/0.1 (student research prototype)"})
    d = json.load(urllib.request.urlopen(req, timeout=90))["hourly"]
    df = pd.DataFrame(d).rename(columns={"time": "time"}); df["time"] = pd.to_datetime(df.time); df["station"] = code
    frames.append(df); print(code, len(df), flush=True); time.sleep(5)
W = pd.concat(frames, ignore_index=True)
spread = W.temperature_2m - W.dew_point_2m
# derived fog-risk index (0-1): small dew-point spread, high humidity, light wind, night/morning favoured by the physics itself
W["fog_risk"] = (((2.5 - spread).clip(0, 2.5) / 2.5) * ((W.relative_humidity_2m - 90).clip(0, 10) / 10) * ((12 - W.wind_speed_10m).clip(0, 12) / 12) ** 0.5).round(3)
W.to_parquet(out / "era5_ecr_hourly.parquet", index=False)
print(W.shape, W.time.min(), W.time.max())
