# ECR-OPT (research prototype)

Unofficial student research prototype. Not an Indian Railways/ECR/CRIS system. Synthetic data. Not for operational or safety use.

## Quick start (Windows)
1. `run_ecr.bat` (repo root, the only launcher) sets up Python, builds the real data file, starts the local server and opens http://localhost:3000/ecr/. `run_ecr.bat help` lists the other commands (test, init, import-*).
4. For the deployed site set `ECR_INGEST_SECRET` (same value as `agent/.env`) and optionally Upstash/KV REST env vars in Vercel, then set `ECR_API_URL=https://vbhsrs.vercel.app/api/ecr` in `agent/.env`.

## Layout
`ecr/` dashboard (reuses `coach/coach.css`) · `api/ecr/` ingest, state, history, health · `contracts/` JSON Schemas · `agent/` Python agent and YAML config · `scripts/ecr-dev-server.js` local stand-in for `vercel dev`.

## Status
Phase 1 (walking skeleton) done. Phase 2: periodicity engine, physics port with golden-vector parity tests (`scripts/gen-golden.js`), wheel wear rate fit, conformal RUL (refuses null limits). Dashboard Wheels tab stays gated until `limits.yaml` is sourced.

## Libraries
In use: ortools, numpy, scipy, pandas, pydantic, tenacity, pyyaml, jsonschema. Installed for Phases 4-6 (`requirements-next.txt`): simpy, networkx, scikit-learn, lightgbm.

## Phase 4: adhesion, braking, ride
`agent/ecr_agent/dynamics/` builds a `dynamics` block in the mech snapshot (Dynamics tab): rail condition from weather, emergency stopping distance across conditions, WSP slide probability and a simplified hunting margin vs wear. All models are unvalidated, parameters are placeholders (`config/dynamics.yaml`), and weather is a labelled replay of real ERA5 when `agent/data/real/weather/` exists, otherwise simulated. Tests: `tests/test_dynamics.py`.

## Real-data models (December 2026)
- **Fog model** (`agent/ecr_agent/real/fogmodel.py`, `ecr/data/fog_model.json`): logistic regression on ERA5 model weather against observed airport visibility below 1 km at Patna and Gaya. Fitted 2015-2022, tested 2023-2025: AUC 0.957, precision 0.575, recall 0.628 (the earlier hand rule: AUC 0.72). It runs in the browser on live Open-Meteo weather.
- **Observed fog climatology** (`ecr/data/real_fog.json`): share of hours with visibility under 1 km by month for Patna, Gaya, Ranchi and Varanasi. January is the worst month (Patna 31.6 %, Varanasi 38.3 %); at Patna in winter the peak is 07:00 IST (about 63 % of hours).
- **Track facts** (`agent/ecr_agent/real/osm.py`): parallel-track count and electrification per timetable section from OpenStreetMap, an estimate.
Refresh with `run_ecr.bat fetchdata` (long download).
