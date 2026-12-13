# FREIGHT_P0_PLAN.md: file plan, data schema, open questions

Companion to `ARCHITECTURE_NOTES.md`. P0 only. No Freight Lab code has been written.

## 1. File plan

Plain scripts, UMD style (same as `learn/assets/rail.js`), so every physics file runs in the browser, in a Web Worker and in Node tests.

```
freight.html                      page shell, tab bar, permanent disclaimer, attribution footer
freight/
  css/freight.css                 reuses --ir-* tokens from index.html
  assets/dfc-map.svg              your SVG, cleaned (white fill removed), used as backdrop only
  js/core/
    store.js                      state, scenarios, localStorage, compressed URL hash
    provenance.js                 envelope helpers, badge renderer, "Explain this number"
    units.js                      SI <-> railway units
    validate.js                   live warning engine (axle load, speed cert, OHE height ...)
    importer.js                   CSV/JSON wizard with column mapping
    tabs.js                       tab router for the 14 tabs
  js/physics/                     pure functions, no DOM, UMD
    davis.js traction.js energy.js suspension.js stability.js contact.js wear.js
    trackdamage.js braking.js traindyn.js aero.js fatigue.js weather-effects.js ops.js econ.js
  js/workers/
    sim.worker.js                 route sim, braking, train dynamics
    montecarlo.worker.js          Tier B
  js/map/
    georef.js                     pixel <-> lat/lon affine fit from anchors
    dfc-map.js                    live SVG overlay: corridors, stations, trains, weather badges
  js/tabs/                        one file per tab (network, rake, dynamics, contact, track,
                                  braking, energy, traindyn, env, ops, econ, compare, data, reports)
api/
  weather.js                      Vercel function: OpenWeatherMap proxy + short cache; key from env
data/
  schema/envelope.schema.json
  corridors.json sections.json stations.json conflicts.json
  geo/*.geojson
  wagons.json bogies.json locos.json cargo.json
  prices.json tariff.json weather-rules.json
tests/
  run.js                          node --test entry
  data-audit.test.js physics.test.js consistency.test.js
  regression-passenger.js         headless Chrome, before/after diff of index.html outputs
  browser.test.js                 10 presets, console errors, screenshots per tab
  source-audit.js                 URL reachability
docs: ARCHITECTURE_NOTES.md README_FREIGHT.md MODEL_NOTES.md DATA_SOURCES.md DATA_AUDIT.md
learn/m11-*.html                  "Learning Module" entry, same style as m01 to m10
```

Reuse: `learn/assets/mathlib.js` and `rail.js` are loaded as they are. Inline-only models (Archard, Klingel, Davis) are mirrored and cross-checked against `index.html` by test (see notes, section 4).

Weather flow: browser -> `/api/weather?lat=&lon=` -> OpenWeatherMap (key in a Vercel environment variable) -> response cached 10 minutes. If `/api` is missing (static preview, offline), the module falls back to a user-entered key stored in `localStorage`, then to climate normals, and says which one it is using.

## 2. Data schema

Every record in `data/*.json` uses this envelope (as in the brief), made strict:

```json
{
  "id": "wagon.BOXNS.axle_load_limit",
  "value": 25,
  "unit": "t",
  "source": {
    "title": "", "url": "", "doc_date": "YYYY-MM-DD",
    "retrieved": "YYYY-MM-DD", "page_or_clause": ""
  },
  "confidence": "verified | secondary | estimate | placeholder",
  "notes": "",
  "alt_values": [
    { "value": 0, "source": { "title": "", "url": "", "doc_date": "", "retrieved": "" }, "note": "why it differs" }
  ],
  "editable": true,
  "status": "operational | planned",
  "last_reviewed": "YYYY-MM-DD",
  "geometry_quality": "surveyed | approximate | schematic | synthetic"
}
```

Rules the audit script enforces (`DATA_AUDIT.md` is generated from it):

1. `id`, `value`, `unit`, `confidence` always present. `unit` is from an allowed list (`t`, `kN`, `m`, `mm`, `km`, `km/h`, `kW`, `INR`, `INR/t`, `%`, `kg/m3` ...), never free text.
2. `confidence = verified` requires a non-empty `source.url`, `doc_date` and `retrieved`. Otherwise the audit fails.
3. `confidence = placeholder` must set `editable: true`. The UI shows a visible badge for `placeholder` and `estimate`.
4. `status = planned` requires `last_reviewed`.
5. Where sources disagree, the record keeps **all** values: `value` is the default, the rest go in `alt_values`, and the UI shows a conflict chip with a chooser. The eight known conflicts in section 12 of the brief are loaded as `conflicts.json` entries from day one.
6. Prices carry `financial_year`. Speeds are stored as separate `loaded` and `empty` records with the certificate reference, never a single speed.
7. Axle load is three separate parameters per corridor: `track`, `bridge`, `wagon`.
8. Geometry is `geometry_quality`-tagged. Lines I derive from OSM are `approximate`; lines from your SVG are `schematic`; SRTM profiles are `synthetic` and `estimate`.

## 3. Open questions for you

Ordered by how much they change the build. Items 1 to 4 block P1.

1. **Weather provider.** You gave an OpenWeatherMap key; the brief names Open-Meteo and NASA POWER. OWM's free tier gives current weather and a 5 day / 3 hour forecast, but **not** history (paid) and its One Call 3.0 needs a card on file. I suggest: OWM for the live and forecast layer (your key), Open-Meteo for the archive and "worst case in window" mode, NASA POWER for climatology. Is that split OK?
2. **The API key.** It is now in this chat. I will **not** write it into any file in the repo. Plan: a Vercel environment variable `OWM_API_KEY` read by `api/weather.js`. A key in browser JavaScript is public to every visitor, and this repo is on GitHub. Can you add the variable in the Vercel project settings, and consider regenerating the key since it has been pasted here?
3. **Map approach.** Your SVG is a black-and-white trace that lost the colours and the Western corridor (your coloured image shows them). Can you send the coloured original as a file? Options: (a) SVG backdrop + my live overlay (matches what you asked for, schematic geometry); (b) a real tile map (Leaflet + OpenStreetMap) for sections and gradient profile, with your SVG as the overview panel; (c) both, switchable. I recommend (c). Which?
4. **What "live" means.** Live weather at stations, a live simulated train moving along the corridor, and live updating graphs (speed-distance, energy, adhesion) are all doable. Real-time **train positions** are not (FOIS and NTES are behind login; the brief forbids scraping them). Is simulated train plus live weather what you want?
5. **Reuse strategy.** Use `RAIL`/`ML` directly and mirror the inline models with equivalence tests (my recommendation), or refactor `index.html` to share code (riskier for the passenger app)?
6. **One-line edit to `index.html`.** May I add a "Freight Lab" button to the header next to "Coach 3D"? It is the only change to existing files.
7. **Commits and previews.** The brief asks for a commit and a Vercel preview after each phase. I will commit per phase only if you confirm. I can push a branch if the repo has Vercel Git integration, but I cannot create the preview deployment myself. Do you want a feature branch (`freight-lab`) rather than `main`?
8. **Phones.** The platform blocks phones on the 3D pages. The brief asks for a responsive module. Freight Lab has no heavy 3D until Tier C, so I plan to allow tablets and phones for it. OK?
9. **Test tooling.** `node --test` needs nothing. For headless-browser tests I would add `puppeteer-core` as a dev dependency (it uses the Chrome already installed). Acceptable?
10. **Data research reach.** I will fetch DFCCIL, PIB, Lok Sabha and Railway Board pages as the brief lists. Some Railway Board PDFs and Lok Sabha pages block automated access or are scans. Anything I cannot read and confirm goes in as `placeholder`, not as a guess. The seed numbers in the brief (wagon tares, 22.82 t BOXNLWMI, the SAIL prices, the "Union Budget 2026-27 Dankuni to Surat" item) will be treated as **leads to verify**, not as facts. Agreed?

## 4. Proposed order after your answers

P1 first slice (so you can see something live early): `data/` envelope + audit script, `stations.json` with the DFC stations and anchors, georeference fit for your SVG, the live overlay with OWM weather badges through `api/weather.js`, and a live speed/adhesion graph driven by the weather. Then continue the phases in the brief.
