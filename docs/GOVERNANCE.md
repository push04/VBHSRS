# Governance
- Default mode is public-safe: asset IDs (`rake_id`, `coach_id`, `wheelset_id`, `link_id`, `loco_id`, `occupant`) are replaced by salted HMAC pseudonyms (`h_xxxxxxxxxx`), including occurrences inside free text; staff fields are dropped.
- `sync/client.send` refuses a public payload containing any raw ID, an unhashed ID field or a staff key, and refuses any non-public payload unless `ECR_ALLOW_REAL_DATA=true` (set only after written permission).
- `redact` refuses to run without a real salt (`init` generates one locally).
- Tests: `agent/tests/test_core.py` (no raw IDs in output, gate failures, real-data block).
- No scraping of NTES/IRCTC/third parties. Real-data providers are not shipped.
