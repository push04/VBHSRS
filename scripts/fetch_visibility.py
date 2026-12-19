"""Download observed airport visibility (METAR) from the Iowa Environmental Mesonet for airports near ECR, 2015-2025.
Source: https://mesonet.agron.iastate.edu/request/download.phtml (public; be polite: one request per station-year, pauses between)."""
import io
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "agent" / "data" / "real" / "visibility"
OUT.mkdir(parents=True, exist_ok=True)
STATIONS = {"VEPT": "Patna", "VEGY": "Gaya", "VERC": "Ranchi", "VEBN": "Varanasi"}
frames = []
for st in STATIONS:
    for yr in range(2015, 2026):
        url = (f"https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station={st}&data=vsby&data=tmpf&data=dwpf&data=relh&data=skyc1&data=wxcodes"
               f"&year1={yr}&month1=1&day1=1&year2={yr + 1}&month2=1&day2=1&tz=Etc/UTC&format=onlycomma&latlon=no&missing=M&trace=T&direct=no&report_type=3&report_type=4")
        for attempt in range(4):
            try:
                txt = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "research-prototype"}), timeout=120).read().decode()
                break
            except Exception as e:  # noqa: BLE001
                print("retry", st, yr, e, flush=True)
                time.sleep(10 * (attempt + 1))
        else:
            continue
        df = pd.read_csv(io.StringIO(txt), na_values=["M"])
        df["station"] = st
        frames.append(df)
        print(st, yr, len(df), flush=True)
        time.sleep(2)
W = pd.concat(frames, ignore_index=True)
W["valid"] = pd.to_datetime(W["valid"])
W["vis_m"] = (W["vsby"] * 1609.34).round(0)
W.to_parquet(OUT / "metar_visibility.parquet", index=False)
print(W.shape, W.valid.min(), W.valid.max())
