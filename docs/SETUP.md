# ECR-OPT setup (real data only)

## What the dashboard shows now
Only real, public inputs:
- **Map:** OpenStreetMap base, OpenRailwayMap track overlay, optional live rain radar (RainViewer). Pan, zoom, click a station, or click anywhere for live weather at that point.
- **Live weather:** Open-Meteo, fetched by the browser every 10 minutes, for 40 stations spread across the zone. Rail condition (dry / damp / wet / dew or fog / leaf or oil) is inferred from it. It is model weather, not a rail-adhesion measurement.
- **Stations, ECR-zone trains, timetable profile:** datameet/railways (CC0, about 2016).
Nothing is simulated. Rolling-stock, depot, wheel, WSP and delay views are absent until real records are imported (`docs/INDIA_DATA_REQUEST.md`).

## Run it on your PC
```
cd C:\Users\DELL\vbhsrs-git
run_ecr.bat
```
This installs the Python packages, rebuilds `ecr\data\real_base.json` if `agent\data\real\datameet\` exists (otherwise it uses the committed file), starts the local server and opens http://localhost:3000/ecr/. You need Node.js installed. The dashboard needs internet for the map tiles and weather.

There is one launcher, `run_ecr.bat` in the repo root (double-click works). `run_ecr.bat help` lists everything: `serve`, `realbase`, `test`, `init`, `weather`, `import-*`.

## Put it on Vercel (vbhsrs.vercel.app)
**You do not need to add any environment variables for the current dashboard.** It is static files plus browser calls to public APIs.
1. Commit and push the repo to the branch Vercel deploys (I have not pushed anything; say when you want me to).
2. Vercel redeploys automatically. Open `https://vbhsrs.vercel.app/ecr/`.
3. Check that the map tiles and the weather status in the top bar load. A blocker such as an ad blocker can stop the weather call.

## Vercel environment file (one-click import)
`agent\vercel.env` is already generated with your ingest secret (git-ignored, never commit it). In Vercel: Project, Settings, Environment Variables, **Import .env**, choose that file, select Production and Preview, then redeploy. Add the two Upstash lines (uncomment them) after you create the database.

## Importing your real records (local only)
```
run_ecr.bat import-template                      (writes docs\templates\failures_template.csv)
run_ecr.bat import-failures "C:\path\to\your_export.csv"
run_ecr.bat serve                                (open http://localhost:3000/ecr/#imp)
```
Required columns: `event_time`, `stop_minutes`, and `cause_code` or `cause_text`. Dates like 31/12/2024 are read day-first, 2024-12-31 as ISO. Bad rows, duplicates and unmapped causes are counted and shown, never guessed (edit `agent\config\cause_aliases.yaml` to map your wording). The summary goes to `ecr\data\imported_summary.json`, which is git-ignored and in `.vercelignore`, so it is not deployed. Rake IDs are shown as salted hashes.

### Depot visits and wheel measurements
```
run_ecr.bat import-depot "C:\path\depot_visits.csv"
run_ecr.bat import-wheels "C:\path\wheels.csv"
```
Depot file: `rake_id, depot, arrival_time, exam_start, exam_end` required; add `schedule_type, coaches, departure_time, scheduled_departure` for post-exam times and the planner replay (it re-plans each day with your real arrivals and exam durations and compares lateness with what happened; hindsight durations, pit lengths from `config\depots.yaml`, not a measured gain). Wheel file: `wheelset_id, km` plus `diameter_mm` and/or `flange_thickness_mm`; wear rates need 3+ measurements per wheelset, and remaining life appears only after you fill verified limits in `config\limits.yaml`. Run `run_ecr.bat import-template` for blank templates.

## Sign-in and Vercel environment variables (what to add)
**Sign-in uses the depot portal's accounts** (same Supabase project, same `profiles` table, same admin approval). The dashboard itself stays public; only the live tab asks you to sign in, because it spends a small third-party quota. The server checks the token and `approved = true` itself, so the browser cannot bypass it. Roles are not restricted yet: any approved depot user can use live data.

| Variable | Needed for | Where it comes from | Secret? |
|---|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | sign-in; the live API checks the user with them | Supabase, Project Settings, API. The depot portal already needs them for its build step, so they are probably set | public values, never use `service_role` |
| `RAILRADAR_API_KEY` | live delay feed | free key at railradar.in | **secret**, server only |
| `ECR_LIVE_REQUIRE_LOGIN` | optional, default `true` | | no |
| `RAILRADAR_RESERVE` | optional, default `25` calls kept in reserve | | no |
| `ECR_INGEST_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | only if a PC agent pushes internal data later | `agent\vercel.env` | **secret** |

**`run_ecr.bat` needs no Vercel variables.** It runs on your PC. Locally it reads the Supabase URL and anon key from `depot\config.js` automatically (so the same logins work at http://localhost:3000/ecr/) and `RAILRADAR_API_KEY` from `agent\.env`. Vercel only matters for the deployed site: add the variables above, then redeploy.
To import everything in one go: Vercel, Settings, Environment Variables, Import .env, choose `agent\vercel.env` after uncommenting the lines you need.

## Live delay data (optional, needs your own free key)
There is **no official public live-delay API** from Indian Railways (NTES and IRCTC are not open to automated use, and the project does not scrape them). The dashboard can instead call **RailRadar**, an independent third-party service with a documented keyed API (https://railradar.in/docs/station-live-board). It is not affiliated with Indian Railways, and its delay accuracy is unverified.
1. Create a free key at https://railradar.in (free plan: 500 calls per billing period, 30 per minute).
2. On Vercel: add `RAILRADAR_API_KEY` (the `agent\vercel.env` file has a commented line for it), then redeploy. Locally: add `RAILRADAR_API_KEY=...` to `agent\.env` and run `run_ecr.bat`.
3. Click any station on the map, then **Live board now**. The server calls the API once, caches the answer 5 minutes per station, and stops calling when 25 calls remain (change with `RAILRADAR_RESERVE`). The key never reaches the browser.
At 500 calls a month this is for spot checks, not continuous monitoring (about 16 calls a day). Paid plans raise the quota. Their terms allow showing the data in your own app, not reselling or bulk redistribution.

## Only when you start importing internal ECR data (later)
Add these in Vercel, Project, Settings, Environment Variables (Production and Preview), then redeploy:

| Name | Value | Needed for |
|---|---|---|
| `ECR_INGEST_SECRET` | the value of `ECR_INGEST_SECRET` in `agent\.env` (run `run_ecr.bat init` to create it) | accepting signed pushes from your PC agent |
| `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | from an Upstash Redis database (Vercel Marketplace, Storage) | keeping pushed snapshots between serverless calls (`KV_REST_API_URL` and `KV_REST_API_TOKEN` also work) |

Never commit `agent\.env`. Real internal data must not be pushed to the public site unless you have written permission and set `ECR_ALLOW_REAL_DATA=true` on the PC; see `docs/GOVERNANCE.md`.

## Data sources shown on the map
OpenStreetMap contributors (ODbL), OpenRailwayMap (OSM data, CC BY-SA), RainViewer radar, Open-Meteo, datameet/railways (CC0). The OSM and OpenRailwayMap tile servers are for light use; if traffic grows, move to a tile provider with an account.

### Optional: NTES live reader
Add `ECR_NTES_ENABLED=true` (and optionally `ECR_NTES_DAILY_MAX`) in Vercel to enable `/api/ecr/ntes`. Leave it unset to keep it off. See DATA_SOURCES.md section O for the limits and the terms-of-use note.
