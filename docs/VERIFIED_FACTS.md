# Verified facts (log)

Only items marked VERIFIED were checked against an official source. Everything else is VERIFY.

| Item | Status | Source / note |
|---|---|---|
| Vercel Function request body default cap 4.5 MB (413 FUNCTION_PAYLOAD_TOO_LARGE) | VERIFIED 2026-12-19 | https://vercel.com/docs/functions/limitations ; opt-in 20 MiB beta needs a 4 GB memory setting (not used; payloads are split by snapshot type and stay under 500 KB) |
| Plain Node functions can read the raw request stream when `config.api.bodyParser=false` | VERIFY on first deploy | The ingest handler reads the stream first; if the body was already parsed it answers 400 with a clear message rather than guessing |
| Upstash / Vercel KV env names | VERIFY | Code accepts `KV_REST_API_URL/TOKEN` and `UPSTASH_REDIS_REST_URL/TOKEN` |
| MapLibre GL version / OpenFreeMap terms | VERIFY (Phase 6) | Phase 1 map is a schematic SVG line diagram, so no tile provider is used yet |
| Open-Meteo, Overpass etiquette, Digitraffic headers | VERIFY (Phase 4/6) | Not used in Phase 1 |
| Existing site stack | VERIFIED (local read) | Static HTML, one CommonJS function `api/assist.js`, Three.js r128 from CDN, Supabase for the depot portal |
| Open-Meteo archive API returns hourly temperature, humidity, dew point, precipitation, cloud, wind for Indian points; `visibility` comes back null | VERIFIED 2026-12-19 (live call) | https://archive-api.open-meteo.com ; fog risk is therefore derived |
| FRA Form 54 bulk CSV export link is deprecated; the paged API `resource/85tf-25kj.csv` works | VERIFIED 2026-12-19 (live call) | https://data.transportation.gov |
| Rijden de Treinen services and disruptions are CC BY 4.0 | VERIFIED 2026-12-19 | https://www.rijdendetreinen.nl/en/open-data/train-archive |
| datameet/railways README states CC0; data about 2016 | VERIFIED 2026-12-19 | https://github.com/datameet/railways |
| Indian parliament PDFs (eparlib.sansad.in, nic.in) are not retrievable by script from here | OBSERVED 2026-12-19 | Timeouts, DNS failure, HTML block page. Not circumvented |
