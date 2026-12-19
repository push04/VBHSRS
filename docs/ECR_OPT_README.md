# ECR-OPT (research prototype)

Unofficial student research prototype. Not an Indian Railways/ECR/CRIS system. Synthetic data. Not for operational or safety use.

## Quick start (Windows)
1. `agent\run_ecr.bat all` — creates the venv, generates `.env` (secret and salt stay local), runs `doctor`, starts the local server, opens http://localhost:3000/ecr/ and starts pushing simulated snapshots.
2. `agent\run_ecr.bat test` — ruff + pytest + API tests (also `scripts\check_all.bat`).
3. `agent\run_ecr.bat export` — regenerate the dashboard's bundled demo data.
4. For the deployed site set `ECR_INGEST_SECRET` (same value as `agent/.env`) and optionally Upstash/KV REST env vars in Vercel, then set `ECR_API_URL=https://vbhsrs.vercel.app/api/ecr` in `agent/.env`.

## Layout
`ecr/` dashboard (reuses `coach/coach.css`) · `api/ecr/` ingest, state, history, health · `contracts/` JSON Schemas · `agent/` Python agent and YAML config · `scripts/ecr-dev-server.js` local stand-in for `vercel dev`.

## Status
Phase 1 (walking skeleton) done. Phase 2: periodicity engine, physics port with golden-vector parity tests (`scripts/gen-golden.js`), wheel wear rate fit, conformal RUL (refuses null limits). Dashboard Wheels tab stays gated until `limits.yaml` is sourced.

## Libraries
In use: ortools, numpy, scipy, pandas, pydantic, tenacity, pyyaml, jsonschema. Installed for Phases 4-6 (`requirements-next.txt`): simpy, networkx, scikit-learn, lightgbm.

## Phase 4: adhesion, braking, ride
`agent/ecr_agent/dynamics/` builds a `dynamics` block in the mech snapshot (Dynamics tab): rail condition from weather, emergency stopping distance across conditions, WSP slide probability and a simplified hunting margin vs wear. All models are unvalidated, parameters are placeholders (`config/dynamics.yaml`), and weather is a labelled replay of real ERA5 when `agent/data/real/weather/` exists, otherwise simulated. Tests: `tests/test_dynamics.py`.
