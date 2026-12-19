# Assumptions (defaults taken because no answer was available)

1. Placement: new web files under `ecr/` and `api/ecr/`; agent under `agent/`; nothing existing is edited. The nav link ("ECR-OPT") is **not yet added**; the diff is proposed in `docs/NAV_LINK.diff.md` for approval (rule 2).
2. UI follows Coach 3D: same CSS tokens, header, `#stage` + dock + tabbed `#side` panel. `coach/coach.css` is linked directly, `ecr/assets/ecr.css` only adds to it.
3. Map in Phase 1 is a **schematic** line diagram (no geography, no coordinates). Real coordinates and tiles come in Phase 6 once verified.
4. Section lengths and station order are schematic placeholders (`verified: false`). Station codes are given only where well known; others are null.
5. API validation uses a small built-in validator in `api/ecr/_lib/validate.js` instead of `ajv` to avoid touching the site's `package.json`. Swap to `ajv` in Phase 7 with approval.
6. Store: Upstash REST if env present, else an in-memory mock (`vercel dev` / local dev server).
7. Python 3.12 present; OR-Tools not installed yet (needed from Phase 3).
8. Local dev server `scripts/ecr-dev-server.js` serves the site and mounts `/api/ecr/*` so the stack runs without a Vercel link.
9. Mode is always `simulated`; every number carries provenance. Wheel limits are `null` until sourced, so no RUL is computed.
