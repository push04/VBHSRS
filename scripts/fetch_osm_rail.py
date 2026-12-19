"""Download OpenStreetMap railway lines for the ECR area via Overpass (ODbL). Main-line style tracks only (no yards, sidings, spurs flagged as service)."""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "agent" / "data" / "real" / "osm"
OUT.mkdir(parents=True, exist_ok=True)
BBOX = "22.3,82.0,27.9,88.6"  # south,west,north,east
Q = f'[out:json][timeout:600];(way["railway"="rail"][!"service"]({BBOX}););out tags geom qt;'
for host in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
    try:
        req = urllib.request.Request(host, data=urllib.parse.urlencode({"data": Q}).encode(), headers={"User-Agent": "research-prototype"})
        data = urllib.request.urlopen(req, timeout=700).read()
        (OUT / "rail_ways.json").write_bytes(data)
        print("ok", host, len(data) // 1024, "KB", len(json.loads(data)["elements"]), "ways")
        break
    except Exception as e:  # noqa: BLE001
        print("failed", host, e, file=sys.stderr)
else:
    sys.exit(1)
