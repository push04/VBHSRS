# ECR-OPT setup (real data only)

## What the dashboard shows now
Only real, public inputs:
- **Map:** OpenStreetMap base, OpenRailwayMap track overlay, optional live rain radar (RainViewer). Pan, zoom, click a station, or click anywhere for live weather at that point.
- **Live weather:** Open-Meteo, fetched by the browser every 10 minutes, for 40 stations spread across the zone. Rail condition (dry / damp / wet / dew or fog / leaf or oil) is inferred from it. It is model weather, not a rail-adhesion measurement.
- **Stations, ECR-zone trains, timetable profile:** datameet/railways (CC0, about 2016).
Nothing is simulated. Rolling-stock, depot, wheel, WSP and delay views are absent until real records are imported (`docs/INDIA_DATA_REQUEST.md`).

## Run it on your PC
```
cd C:\Users\DELL\vbhsrs-git\agent
run_ecr.bat all
```
This installs the Python packages, rebuilds `ecr\data\real_base.json` if `agent\data\real\datameet\` exists (otherwise it uses the committed file), starts the local server and opens http://localhost:3000/ecr/. You need Node.js installed. The dashboard needs internet for the map tiles and weather.

Other commands: `run_ecr.bat serve` (server only), `run_ecr.bat realbase` (rebuild the real data file), `run_ecr.bat test` (ruff, pytest, node tests), `run_ecr.bat weather` (optional: download 2015-2025 ERA5 history, large).
Developer-only (simulated data, never shown on the dashboard): `init`, `doctor`, `run`, `export`.

## Put it on Vercel (vbhsrs.vercel.app)
**You do not need to add any environment variables for the current dashboard.** It is static files plus browser calls to public APIs.
1. Commit and push the repo to the branch Vercel deploys (I have not pushed anything; say when you want me to).
2. Vercel redeploys automatically. Open `https://vbhsrs.vercel.app/ecr/`.
3. Check that the map tiles and the weather status in the top bar load. A blocker such as an ad blocker can stop the weather call.

## Only when you start importing internal ECR data (later)
Add these in Vercel, Project, Settings, Environment Variables (Production and Preview), then redeploy:

| Name | Value | Needed for |
|---|---|---|
| `ECR_INGEST_SECRET` | the value of `ECR_INGEST_SECRET` in `agent\.env` (run `run_ecr.bat init` to create it) | accepting signed pushes from your PC agent |
| `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | from an Upstash Redis database (Vercel Marketplace, Storage) | keeping pushed snapshots between serverless calls (`KV_REST_API_URL` and `KV_REST_API_TOKEN` also work) |

Never commit `agent\.env`. Real internal data must not be pushed to the public site unless you have written permission and set `ECR_ALLOW_REAL_DATA=true` on the PC; see `docs/GOVERNANCE.md`.

## Data sources shown on the map
OpenStreetMap contributors (ODbL), OpenRailwayMap (OSM data, CC BY-SA), RainViewer radar, Open-Meteo, datameet/railways (CC0). The OSM and OpenRailwayMap tile servers are for light use; if traffic grows, move to a tile provider with an account.
