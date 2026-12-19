# Security checklist (Phase 1 state)
- [x] Secret only in env (`agent/.env` git-ignored; Vercel env var). Never echoed.
- [x] HMAC-SHA256 over `ts.raw_body`, constant-time compare, +-300 s replay window, tests for tamper/replay.
- [x] Content-type check, 1 MB body cap with 413, schema validation per type, version check, idempotency (SET NX EX 600).
- [x] No body or secret logging. Public read endpoints are read-only and cached 5 s.
- [x] Dashboard escapes by construction (textContent only, no innerHTML).
- [ ] Rate limits and feedback endpoint (Phase 7). [ ] Pinned CDN/map deps (Phase 6). [ ] ajv swap (Phase 7). [ ] Verify raw-body handling on first Vercel deploy (see VERIFIED_FACTS).
- CORS: state endpoints are same-origin; no CORS headers set.
