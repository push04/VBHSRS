# ECR-OPT v2 — Mechanical-First Claude Code Master Prompt
**Rolling-stock health, coaching-depot throughput, wheel/WSP/brake/suspension analytics, and network congestion — one connected system**

Save as `docs/MASTER_PROMPT.md`, then tell Claude Code: "Read docs/MASTER_PROMPT.md fully, then execute Phase 0."

---

## 0. HOW TO WORK (obey always)

1. Work in **phases** (Section 14). Finish a phase, run its acceptance commands, report, then continue.
2. **Never break the live site** `vbhsrs.vercel.app`. New web files go under `ecr/` and `api/ecr/`. Edit existing files only to add one nav link; show me the diff first.
3. **Verify before you claim.** For any API, package, Vercel/Upstash/Neon behaviour, or railway norm you are unsure of, check the official source and log it in `docs/VERIFIED_FACTS.md`. Never invent station codes, coordinates, wheel limits, schedule periodicities, or depot capacities. Mark unverified values `VERIFY` in config and show a `verified: false` badge in the UI.
4. **Provenance on every number:** `simulated | estimated | observed | user_import | replay`. Default mode is `simulated`.
5. **Data governance gate (hard rule):** the dashboard is public. Real internal railway data (ICMS/CMM/COA/depot records, WSP logs, detector logs, staff data) must **never** be pushed to the public dashboard unless I set `ECR_ALLOW_REAL_DATA=true` after confirming written permission. Default pipeline redacts/anonymises (hash coach/wheelset IDs with a local salt; no staff names; coarse timestamps). Implement `redact.py` + tests that prove no raw IDs leave the machine in public mode.
6. No secrets in git. Small commits (`feat:`, `fix:`, `test:`, `docs:`). Tests with code. Windows 10/11 is the primary OS.
7. If blocked on something only I can provide (repo path, Vercel link, Upstash/Neon credentials, permission to use real data), stop and ask one precise question. Otherwise proceed with defaults and log them in `docs/ASSUMPTIONS.md`.
8. Style: type hints, docstrings, `ruff` + `pytest` clean, plain human-sounding comments.

---

## 1. MISSION, SCOPE, HONESTY

**Mission:** Build **ECR-OPT**, a decision-support prototype for **East Central Railway (ECR, HQ Hajipur; divisions DDU, Danapur, Dhanbad, Samastipur, Sonpur)** that connects **mechanical reliability and depot throughput to network congestion**. Rolling-stock problems (brake binding, hot axles, wheel flats, late rake placement, pit-line queues, sick-line detention) create en-route stoppages, late departures and platform/line occupancy, which then propagate as congestion. ECR-OPT must (a) model each mechanical subsystem, (b) optimise depot and maintenance decisions, (c) quantify the downstream traffic impact, and (d) still cover all other departments' causes.

**Primary focus (mechanical / C&W, ~70% of effort):** wheel wear and wheel defects, wheel slide protection (WSP) and adhesion, braking and brake binding, bogie/suspension health, wayside detectors, coaching depot (pit lines, primary/secondary maintenance, sick line, IOH/POH pipeline, rake links), rolling-stock detention, and maintenance planning.
**Secondary (~30%, must not be ignored):** Operating (control, rake links, platform occupancy, crossings), Engineering (track, speed restrictions, blocks), S&T (signal/point failures), Electrical (OHE/TRD, electric locos, coach electricals), Commercial (stoppages, crowd), Stores (spares). Network congestion analytics/forecast/optimiser from the v1 design stay, condensed (Section 9).

**Three deliverables that must work together**

| # | Deliverable | Runs where |
|---|---|---|
| A | `run_ecr.bat` launcher | My Windows PC |
| B | Python agent `ecr_agent` | My Windows PC |
| C | ECR dashboard + serverless API on my existing site | `vbhsrs.vercel.app/ecr/` |

**Honesty rules (show in UI and docs):**
- Real mechanical data lives in internal systems (ICMS, CMM, COA, CMS, depot registers, WSP/detector logs). Public sources give **norms, schedules, capacities, taxonomies and aggregate statistics**, not asset-level health. So in public mode asset-level data is **synthetic**, parameterised from published documents, and labelled. A CSV/manual import path exists for real data, governed by rule 5 above.
- Physics models are **simplified and not validated** against measured wheel profiles or a multibody model. Show "model status: unvalidated" wherever wear/hunting/ride numbers appear.
- Optimisation gains are **simulated**, never claimed as real-world results. Vendor/literature gains are cited as such.
- Unofficial student research prototype; not an Indian Railways/ECR/CRIS/RDSO system; not for operational or safety decisions. Banner on every page.
- No scraping of NTES/IRCTC/third parties; real-data providers ship disabled.

**Non-goals:** safety-critical control, signalling logic, ticketing, personnel appraisal.

---

## 2. RESEARCH FINDINGS THAT SHAPE THE DESIGN (treat as inputs; re-verify in Phase 0)

### 2.1 Indian Railways facts (published sources)
- **Maintenance schedules differ by coach type.** ICF coaches (per Zonal Railway documents): trip schedule; Schedule A monthly (±3 days); Schedule B tri-monthly (±7 days); IOH every 9 months (+30 days); POH every 18 months (+30 days). LHB (per the LHB maintenance manual, Vol II): D1 every trip/weekly; D2 monthly ±3 days; D3 half-yearly ±15 days, plus shop schedules. Make periodicities **config per coach type** with a `source` and `verified` flag. Do not hard-code.
- **Primary vs secondary depots:** primary depot does complete maintenance of its based coaches (DRS card, history card, POH/NPOH sending); secondary end does pit-line examination (trip schedule) and reports defects to the primary. A reference doc cites a **clear maintenance time of ~6 hours on the pit** for primary maintenance; treat as a config default (`VERIFY`).
- **ECR depot data exists publicly.** An ECR depot-activity PDF lists Dhanbad examination pits with capacities (Pit-1: 17 ICF/16 LHB; Pit-2: 22/20; Pit-3: 24/22; Pit-4: 24/22), Gomoh (15 ICF) and Barkakana (13 ICF), plus sick-line availability and primary/secondary maintenance train lists. Use as the Dhanbad-division seed; resolve other ECR depots (e.g., Rajendra Nagar Terminal/Patna, Danapur, DDU, Gaya, Barauni, Muzaffarpur) from ECR documents. All `VERIFY`.
- **Wayside detection:** Railway Board's LHB maintenance-infrastructure letter specifies detector spacing: ABD (acoustic bearing) and WILD approx. every 400–500 km and near terminals; Machine Vision System Type-A (under-slung/hanging parts) approx. 400–500 km; Type-B (rolling-in examination) before terminals at ≤30 km/h; Hot Axle/Hot Wheel/Hot Box detectors approx. every 150–200 km. A 2026 PIB release reports **24 WILD and 25 OMRS** installed on IR and **MVIS on pilot** (NFR, DFCCIL, SECR). A Railway Board procurement note lists tentative new indigenous WILD sites by zone (ECR among them). A WILD site at Barwadih (Dhanbad division) is mentioned in an RDSO/IIT-Kanpur-era deck. `VERIFY` all ECR sites.
- **WSP matters:** a Railway Board letter (Sept 2024) states WSP plays an important role in **preventing wheel shelling in LHB coaches** and that depots must download WSP data, analyse faults and rectify them; **IRIMEE** was nominated to build the WSP maintenance iGOT module. Design the WSP module around downloadable event logs and fault analysis.
- **Wheel profile:** RDSO issued a draft specification for a **Wheel Profile Measurement System** (reference wheel-profile drawing for LHB/ICF/Vande Bharat/MEMU). Wheel measurement fields should follow that vocabulary (diameter, flange thickness/height, qR, tread wear) with limits supplied by config.
- **Failure taxonomy (Railway Board coaching monitoring letter, 2017)** categorises mechanical defects, e.g., wheel defect (hot axle/RB failure, wheel skidding), bogie and suspension gear defects (hanging parts, broken springs), air brake system defects (**brake binding**, pressure problems, DV/BC leakage, BP/FP pipe/angle cock), plus coach electrical defects. A depot "en-route trouble attention" table uses: train parting, hot axle, flat places, wheel changing, door bent, breakdown, pressure trouble, brake binding, angle cock, derailment, long haul, misc. Implement a **config-driven cause taxonomy** merging both (`taxonomy.yaml`), each cause mapped to a responsible department.
- **Brake binding is a major punctuality-loss source:** Railway Board notes (2017) report that of 1,439 coaching punctuality-loss cases in 2016-17, 372 (>25%) were brake binding; a Feb 2025 note again flags brake-binding cases and names ECR among zones with repeat coaches. Use only as context; never as an ECR statistic.
- **Data-quality warning from audit:** CAG audits found ICMS gaps (rake composition accuracy, POH-overdue coaches in consists, sick/fit status not maintained in ECR at the time) and found **no permissible detention norms for wagons at sick lines** (53,815 wagons across four zones detained >9 h in one audit). Therefore: model data uncertainty explicitly, and make detention norms **configurable parameters**, not assumptions.
- **Condition-based maintenance is an official direction:** a Railway Board minutes note says on-board and wayside condition monitoring could keep sick marking under control even with longer IOH/POH periodicity. Add a "periodicity rationalisation what-if" feature.
- India's control stack: RTIS GPS into COA; CTC/TMS and Kavach rollout; AI-assisted traffic management planned. ECR-OPT is an **advisory layer**.

### 2.2 International precedents to copy

| Feature | Precedent | Adaptation |
|---|---|---|
| Depot/yard planning: match arriving units to departures, schedule service tasks, park, route | **NS (Netherlands) Train Unit Shunting & Servicing (TUSS)**; local search (HIP) was the first method to solve full real instances; **TORS** simulator from TU Delft | `depot/` twin + planner: CP-SAT for small yards, local search/ALNS for large; TORS-style validator |
| WSP activations as an **adhesion sensor** and autumn wheel-flat management | **UK**: Network Rail/RAIB/RSSB; train operators sharing WSP data; Met Office low-adhesion forecasts; WSP-linked sanding; rail-head treatment trains; Transport for Wales 2018 wheel-flat investigation | Adhesion index from weather + WSP events; fog/dew season module; "wheel-flat surge" early warning |
| Wayside wheel impact and profile monitoring | UK/US WILD and wheel profile detectors; **MxV Rail** wheel-end-of-life prediction from detector data | Wear-rate extrapolation, wheel-change planning |
| Hybrid supervised + reinforcement learning for wheel wear and reprofiling decisions with limited measurements | Kaewunruen (2025); composite wear index RUL under sparse data; NYC Transit truing/replacement forecasting | Physics-informed + ML wheel RUL with conformal intervals; RL for reprofile timing (optional) |
| Predictive maintenance to raise network velocity | Rail network ML (Li et al.); gross-tonne-mileage as lifetime variable for freight wheelsets | Include km and GTM exposure; link failures to traffic impact |
| Open data, REST/MQTT, attribution | Finland Digitraffic | API design |
| Meet/pass planning, corridor optimisation, calibrated twin | USA Class I; Germany DB/DSD | Network layer (Section 9) |

---

## 3. DEPARTMENT COVERAGE MATRIX (mechanical-led, all departments represented)

Every delay, failure and recommendation carries `dept` and `cause_code`. Provide a **Delay-by-department** view (Pareto + stacked trend) with drill-down to sub-cause.

| Dept | Entities modelled | Typical causes in model | Interfaces |
|---|---|---|---|
| **Mechanical (C&W)** | coaches, rakes, wagons, wheelsets, brake gear, bogies, depots, pit/sick lines | brake binding, hot axle, flats/shelling, wheel change, pressure trouble, broken spring, hanging parts, late rake readiness, overdue schedules | Core modules (Section 6) |
| **Mechanical/Electrical (locos)** | loco sheds, loco availability | loco failure, power shortage (config), loco change delays | `fleet/loco.py` light model (availability + failure rate) |
| **Electrical** | OHE/TRD, coach electricals, AC/alternator | OHE failure, power block, coach dark, AC failure | Failure events with `dept=electrical` |
| **Operating** | control, rake links, platform/loop occupancy, crossings, priority | waiting for crossing, platform not available, rake placement | Network + depot optimiser |
| **Engineering** | track, speed restrictions, blocks, geometry | TSR, maintenance block, track defect | Simulator `block`/`speed_restriction` events |
| **S&T** | signals, points, axle counters, detector power/comm | signal/point failure | Failure events |
| **Commercial** | stoppages, loading, crowd | extended dwell, chain pulling (ACP) | Dwell model |
| **Stores** | spares, wheelsets, DV kits | spare unavailable → longer sick-line time | Spares stock parameter in depot twin |
| **External/Weather** | fog, dew, rain, cattle/trespass | fog restriction, low adhesion | Weather module |

---

## 4. ARCHITECTURE

```
 PC (Windows)                                                         Vercel (existing site)
┌──────────────────────────────────────────────────────────┐         ┌─────────────────────────────┐
│ run_ecr.bat → .venv → python -m ecr_agent <cmd>           │         │ /ecr/ dashboard (tabs)      │
│                                                          │  signed │ /api/ecr/ingest?type=       │
│ providers → event store (SQLite)                         │  HTTPS  │   network | mech | depot    │
│   │                                                      │ ──────► │ /api/ecr/state?type=        │
│   ├─ network: estimator, congestion, bottleneck, forecast │  push   │ /api/ecr/history|health     │
│   ├─ mech: fleet, wheels, wsp/adhesion, brakes, suspension│         │ Upstash Redis (latest)      │
│   │        detectors, reliability, failures, attribution  │         │ Neon Postgres (history)     │
│   ├─ depot: pit/sick/IOH twin + planner (CP-SAT/ALNS)     │         │ Vercel Blob (reports)       │
│   ├─ sim: SimPy twin (traffic + depot + failure injection)│         └─────────────────────────────┘
│   └─ optimize + recommend (explainable) → redact → sync   │
│ local debug API 127.0.0.1:8787; offline queue             │
└──────────────────────────────────────────────────────────┘
```

**Push, not pull:** Vercel Functions have ephemeral read-only filesystems, a 4.5 MB request-body cap (20 MiB opt-in beta exists), and no persistent WebSocket server. The agent pushes signed JSON; the dashboard polls. **Split payloads by `snapshot_type`** (`network`, `mech`, `depot`) so each stays < 500 KB. Verify limits in Phase 0.

**Existing site integration:** the site already has a **Depot Portal** (`/depot/index.html`), **Coach 3D**, **Learning Modules** and the **RS-HSRA** simulator. Phase 0 must inspect them. Reuse the visual system; **link, don't duplicate**: ECR "Wheels & Hunting" views deep-link to the RS-HSRA lab; depot tab links to the Depot Portal if it fits.

### Repo layout
```
/ (existing site untouched)
├─ ecr/                      dashboard (static HTML/ES modules)
│  ├─ index.html  assets/{app,map,charts,tabs/*.js, ecr.css}
│  └─ data/{demo_network.json, demo_mech.json, demo_depot.json}
├─ api/ecr/                  ingest.js state.js history.js health.js _lib/
├─ contracts/                *.schema.json + examples (network, mech, depot)
├─ agent/
│  ├─ run_ecr.bat  requirements.txt  .env.example
│  ├─ config/ ecr.yaml, sections.yaml, depots.yaml, fleet.yaml, taxonomy.yaml,
│  │          periodicity.yaml, limits.yaml, detectors.yaml, priorities.yaml
│  ├─ ecr_agent/
│  │  ├─ cli.py config.py logging_setup.py redact.py
│  │  ├─ providers/ (simulated, csv_import, finland, ntes_stub)
│  │  ├─ store/        network/ (osm, graph, snapping)   estimate/ analytics/
│  │  ├─ physics/      (hertz.py creep_polach.py wear_archard.py hunting_klingel.py ride_sperling.py braking.py)
│  │  ├─ mech/         (fleet.py wheels.py wsp.py adhesion.py brakes.py suspension.py detectors.py reliability.py failures.py attribution.py)
│  │  ├─ depot/        (model.py jobs.py planner_cpsat.py planner_ls.py validator.py baselines.py readiness.py)
│  │  ├─ ml/           (features.py baseline.py quantile.py conformal.py survival.py backtest.py priority_model.py)
│  │  ├─ sim/          (engine.py traffic.py depot_proc.py failure_injection.py scenarios.py calibration.py)
│  │  ├─ optimize/     (cpsat_traffic.py recommend.py explain.py)
│  │  ├─ sync/ (client.py signing.py queue.py)   api_local.py
│  └─ tests/ (unit, parity, benchmarks)
├─ docs/ (MASTER_PROMPT, ARCHITECTURE, METHODS, DATA_SOURCES, SECURITY, GOVERNANCE, VERIFIED_FACTS, ASSUMPTIONS, RUNBOOK)
└─ vercel.json               merge, never overwrite
```

---

## 5. DATA CONTRACTS (the "connected well" backbone)

Three JSON Schemas (draft 2020-12), each with `schema_version`, `snapshot_id` (uuid, idempotency key), `snapshot_type`, `generated_at` (UTC), `agent{id,version}`, `mode`, `provenance_mix`, `public_safe: true|false`, plus examples in `contracts/`. Python validates with pydantic + `jsonschema` before sending; the API validates with `ajv`; both reject unknown versions.

**5.1 `network` snapshot** (as v1): trains (position, delay, p10/p50/p90 arrival, `position_method`, `confidence`), sections (utilisation %, Railway Board band `<80|80-100|100-120|120-150|>150`, congestion_index, headway), bottlenecks, traffic recommendations, forecast, scenarios, kpis. Caps: trains ≤ 1500.

**5.2 `mech` snapshot** (core of v2):
```jsonc
{
 "fleet": { "rakes": 0, "coaches": 0, "wagons": 0, "locos": 0, "data_quality": ["synthetic"] },
 "rakes": [{ "rake_id":"hash","type":"LHB|ICF|VB|MEMU|EMU|BOXN|BCN|OTHER","coaches":22,
   "primary_depot":"DHN","link_id":"…","status":"in_service|at_pit|sick_line|ioh|poh|awaiting_placement",
   "next_schedule":{"type":"A|B|IOH|POH|D1|D2|D3","due":"…","overdue_days":0},
   "risk":{"brake_binding":0.0,"wheel_flat":0.0,"wsp_fault":0.0,"hot_axle":0.0,"suspension":0.0},
   "top_risk_driver":"…" }],
 "wheels": { "wheelsets":0, "near_limit":0, "open_flats":0, "open_shelling":0,
   "life_left_km": {"p10":0,"p50":0,"p90":0}, "model_status":"unvalidated",
   "forecast":[{"group":"DHN-LHB-A","parameter":"diameter|flange_thickness|tread_wear","current":0,
     "limit":0,"rul_km_p10":0,"rul_km_p50":0,"rul_km_p90":0,"action":"turn|change|monitor","window":"…"}] },
 "wsp_adhesion": { "events_24h":0, "by_section":[{"section_id":"…","activations_per_100km":0,"adhesion_index":0.0}],
   "wsp_data_overdue_rakes":0, "faults":[{"type":"speed_sensor|dump_valve|controller|unknown","count":0}] },
 "brakes": { "brake_binding_cases_30d":0, "high_risk_rakes":[…], "stopping_distance_margin_m":{"p10":0} },
 "suspension": { "ride_index_wz":{"p50":0,"p90":0}, "broken_spring_open":0, "hunting_speed_margin_kmph":0 },
 "detectors": [{ "id":"…","type":"WILD|OMRS|ABD|HABD|MVIS_A|MVIS_B|WPMS","location":"…","section_id":"…",
   "status":"up|down|unknown","alarms_24h":0,"verified":false }],
 "detector_coverage": { "gaps":[{"from":"…","to":"…","km":0}], "spacing_rule_ref":"RB-LHB-2017" },
 "failures_recent": [{ "ts":"…","cause_code":"BRAKE_BINDING","dept":"mechanical","train_no":"…",
   "section_id":"…","stop_duration_min":0,"downstream_delay_min":0,"provenance":"simulated" }],
 "delay_by_department": [{ "dept":"mechanical","minutes":0,"share":0.0,"top_causes":[…] }],
 "mech_recommendations": [{ "id":"…","type":"wheel_turn|wheel_change|prioritise_pit|hold_rake|extra_inspection|wsp_download|speed_caution|detector_site|periodicity_review|spare_stock",
   "target":"…","action_text":"…","expected_benefit":{"delay_min_avoided":0,"detention_h_avoided":0},
   "confidence":0.0,"constraints_checked":[…],"rationale":"…","status":"proposed" }],
 "kpis": { "rake_availability_pct":0,"overdue_schedules_pct":0,"brake_binding_per_mcoachkm":0,
   "flats_per_1000_wheelsets":0,"en_route_failure_delay_min":0,"detector_coverage_pct":0 }
}
```

**5.3 `depot` snapshot:** per depot: pits (capacity in coaches, occupant, until), sick line (capacity, occupant, detention hours vs configurable norm), queue, **rake_readiness** list (rake, departure_time, ready_eta p50/p90, `at_risk`), staff shift load (aggregate only), plan Gantt (jobs with resource/start/end), KPIs (avg primary-maintenance turnaround, pit utilisation, detention over norm, late-ready departures), recommendations.

Rules: UTC in transit, IST display (`Asia/Kolkata`); all lists capped; IDs hashed when `public_safe`; bump `schema_version` on change.

---

## 6. MECHANICAL ENGINE SPECS (the core)

### 6.1 Fleet and asset registry (`mech/fleet.py`)
- Seeded **synthetic fleet** for ECR pilot depots: rakes with formation, type (ICF/LHB/VB/MEMU/EMU; BOXN/BCN coal rakes), mileage since schedules, age, wheelset states, brake equipment (DV type, POH dates), WSP-fitted flag, bogie type. Parameterise counts from the ECR depot PDFs (holding, primary rakes) where `verified`.
- `csv_import` provider and templates (`templates/*.csv`) for real data (rakes, schedules due, wheel measurements, failures, WSP log exports, detector alarms). All imports pass through governance (Section 11).
- Schedule engine: next-due and overdue computation from `periodicity.yaml` (grace days, per type), POH/IOH pipeline into workshops, spare coach requirement estimate.

### 6.2 Wheels (`mech/wheels.py`, `physics/`)
- **Physics library (port from my RS-HSRA code):** Hertz contact (a, b, p0), Polach creep force, Archard wear volume and T-γ wear index, Klingel equivalent conicity and hunting critical speed, Sperling Wz ride index. **Read the existing site's JS first (Phase 0), port to Python, and add parity tests** (same inputs → outputs within tolerance, using golden vectors exported from the JS). Dashboard links back to the RS-HSRA lab for the theory.
- **Wheelset state:** diameter, flange thickness/height, qR, tread wear/hollow tread, flat length (mm), shelling flag, exposure (km, GTM proxy, brake-application count, curvature exposure).
- **Wear model:** deterministic Archard-type progression per km modulated by curvature, speed, axle load, adhesion/lubrication, braking intensity → predicts diameter loss and flange thickness loss; **ML residual** (LightGBM) on top when measurements exist; **RUL** = distance/time to limit for each controlling parameter with conformal intervals (composite wear index idea for sparse data). Multi-cycle life: reprofiling cycles remaining until condemning diameter.
- **Limits** in `limits.yaml`, per vehicle class (LHB/ICF/VB/MEMU/loco/wagon), each `source` + `verified`. Never hard-code. Reference RDSO wheel-profile drawing and IR maintenance manuals; leave `VERIFY`.
- **Decisions:** schedule turning (UFWL/pit lathe) before limits; choose turn vs change; group wheelsets by depot to batch lathe time. Optional RL policy for reprofile timing (Phase 8), compared to a threshold policy baseline.
- **Defect models:** flat formation hazard rises with low adhesion + WSP absence/fault; shelling risk tied to WSP health in LHB; outputs `wheel_flat` and `shelling` risk per rake.

### 6.3 WSP and adhesion (`mech/wsp.py`, `mech/adhesion.py`)
- **WSP event model:** activations per rake per 100 km; per-axle patterns; fault signatures (speed sensor, dump valve, controller) as synthetic classes; "WSP data download overdue" tracking (aligned with the Railway Board directive to download and analyse WSP data).
- **Adhesion index** per section/time from weather (fog, dew point spread, humidity, rain; Open-Meteo, verify) **plus** WSP activation density. Following UK practice, treat WSP activations as a **crowd-sensed low-adhesion map**; low adhesion also explains braking distance growth and flat formation.
- **Outputs:** adhesion heat layer on the map; "wheel-flat surge early warning" when activation density and adhesion index jump; recommendations (sanding check, WSP rectification priority, speed caution) with expected benefit (avoided flats, avoided SPAD-risk proxies are **not** modelled; no safety claims).
- Season focus: winter fog/dew (current month is December).

### 6.4 Braking and brake binding (`mech/brakes.py`, `physics/braking.py`)
- **Stopping-distance model:** brake force from brake percentage/brake-power certificate inputs (config), adhesion limit, gradient, speed, reaction/build-up time; outputs braking distance and margin vs signal spacing; reuse RS-HSRA braking logic where it exists.
- **Brake-binding risk model (per rake/coach):** features from the Railway Board investigation themes (DV leakage/age and POH date, hose twist/replacement at pit, pit-line activity quality, previous BB cases, coach type, brake-gear age), plus operating exposure (gradients, brake applications, ambient humidity). Output probability and top drivers (explainable via SHAP-like feature contribution or simple GAM).
- **Failure-to-traffic link:** BB/hot-axle/pressure-trouble events generate en-route stoppage with a duration distribution (`failures.py`), which the simulator injects into block sections.
- **Detention:** definitions in config: (a) *en-route detention* (train stopped due to rolling-stock fault), (b) *rake detention at depot* (time beyond norm at pit/sick line), (c) *loco detention*, (d) *wagon sick-line detention* (CAG found no norms; make `norm_h` a parameter). KPIs for each.

### 6.5 Suspension and ride (`mech/suspension.py`)
- Degradation states: broken coil spring, dashpot oil leak, air-spring leakage, worn bump stops; effect on primary/secondary stiffness/damping (parametric).
- Simplified quarter-car vertical model + lateral stability screening: **ride index (Wz)** vs track quality class; **hunting critical speed** vs equivalent conicity (rises as wheels wear → lowers margin). Output a **speed-caution recommendation** and "inspect at next pit" trigger. WILD alarms (high impact: flats, broken spring, dashpot leak) feed this.
- Always label `unvalidated`; include sensitivity sliders in the UI.

### 6.6 Wayside detector network (`mech/detectors.py`)
- Config of detectors (type, chainage, section) in `detectors.yaml` (`verified:false` until I confirm): WILD, OMRS/ABD, HABD/HAHW, MVIS-A/B, WPMS.
- **Coverage-gap analysis:** compare actual detector positions to Railway Board spacing guidance (ABD/WILD/MVIS-A ~400–500 km, HAHW ~150–200 km, plus near terminals); output gaps along ECR corridors; **siting optimiser** (set-cover / p-median on the track graph) to suggest where an extra detector reduces expected undetected-defect run length or en-route failures.
- **Alarm pipeline:** alarm → severity → action (stop at next station / examine at next pit) → detention minutes → traffic effect (injected in sim). Track **alarm-to-action latency**.
- Public mode: synthetic alarm rates; real alarm CSV import under governance.

### 6.7 Reliability and predictive maintenance (`mech/reliability.py`, `ml/survival.py`)
- Component hazards (Weibull/Cox or gradient-boosted survival) for wheelsets, DVs, springs, bearings, with exposure in km/GTM; **gross-tonne-mileage** as a lifetime variable for freight wheelsets.
- **Sick-marking forecast** per depot (next 7 days) → spare-coach requirement and pit-load forecast.
- **Periodicity what-if:** simulate extending/shortening IOH/POH or schedule intervals given condition monitoring; report failure risk, pit load, rake availability trade-offs (advisory; flagged as policy-level).
- Backtest on synthetic ground truth and, when available, imported data; always compare to a fixed-interval baseline.

### 6.8 Failure injection and cross-department attribution (`mech/failures.py`, `mech/attribution.py`)
- Failure generator per taxonomy: rate × risk score × exposure; duration distributions per cause (config); affects: stop in section (blocks track), speed restriction, rake pulled to sick line, late placement.
- **Attribution:** each delay minute tagged `dept` + `cause_code`, separating **primary** (the failing train) from **secondary** (trains delayed behind it, computed with the bottleneck engine). Output "network delay minutes caused" per cause, not just counts. Dashboard shows Pareto by cause and department, and mechanical share trend.

---

## 7. COACHING DEPOT DIGITAL TWIN AND PLANNER (`depot/`)

**Entities:** depot, pit lines (length in coaches, covered/uncovered), washing line/ACWP, sick line, IOH shed, platform maintenance points, tracks for stabling, wheel lathe/crane/gantry resources, shifts and staff pools (aggregate), spares (wheelsets, DV kits), rake links (which rake works which train on which day), **arrival and departure timetable from the network module** (arrival delays flow in).

**Jobs:** trip schedule/primary/secondary attention, schedule A/B/IOH (or D1/D2/D3), wheel turning, coach attention, washing, sick-line repairs, shunting moves. Durations as distributions in config (defaults from published norms; `VERIFY`).

**Planner (inspired by NS TUSS):** four coupled decisions: **matching** (arriving rake → next departure/rake link), **parking/pit assignment**, **servicing schedule**, **routing/shunting**. Implement:
1. **CP-SAT exact model** (OR-Tools): interval variables per job, `NoOverlap`/cumulative per resource, ready-by-departure deadlines, pit-length and track-capacity constraints, shift windows, min/max gap between schedules, precedence (wash after exam, etc.). Objective: minimise Σ weighted rake **lateness vs departure** (late rake = late departure = line occupancy downstream) + overdue-schedule penalty + pit idle + plan-change penalty. Time limit configurable.
2. **Local search / ALNS fallback** for large depots, partial-order schedule representation, warm-started from the previous plan.
3. **Baselines:** FIFO and earliest-departure-first. Independent `validator.py` re-checks every plan (and must catch injected violations in tests).
4. **Disruption handling:** late arrival, extra sick marking, resource outage (pit/lathe down), re-plan within seconds on a rolling horizon.
5. **Outputs:** Gantt plan, `rake_readiness` with p50/p90 ready-ETA, at-risk departures, recommendations (prioritise rake X at pit 2, hold rake Y, borrow spare, move lathe slot), and **simulated effect on departure delay and downstream congestion**.
6. **KPIs:** pit utilisation, avg primary-maintenance turnaround, rake detention over norm, late-ready departures, overdue schedule %, sick-line queue time.
7. Optional benchmark harness against a TORS-style instance format (verify license/availability before using any external code).

---

## 8. CONFIG FILES (create with documented defaults; all values `source` + `verified`)

`config/taxonomy.yaml` — merged cause taxonomy:
```yaml
causes:
  BRAKE_BINDING:   {dept: mechanical, group: air_brake}
  PRESSURE_TROUBLE:{dept: mechanical, group: air_brake}
  ANGLE_COCK:      {dept: mechanical, group: air_brake}
  HOT_AXLE:        {dept: mechanical, group: wheel_bearing}
  WHEEL_FLAT:      {dept: mechanical, group: wheel}
  WHEEL_CHANGE:    {dept: mechanical, group: wheel}
  WHEEL_SKIDDING:  {dept: mechanical, group: wheel}
  BROKEN_SPRING:   {dept: mechanical, group: suspension}
  HANGING_PART:    {dept: mechanical, group: underframe}
  TRAIN_PARTING:   {dept: mechanical, group: coupling}
  LOCO_FAILURE:    {dept: mechanical_loco, group: loco}
  COACH_DARK:      {dept: electrical, group: coach_electrical}
  OHE_FAILURE:     {dept: electrical, group: traction}
  SIGNAL_FAILURE:  {dept: snt, group: signalling}
  TSR_BLOCK:       {dept: engineering, group: track}
  CROSSING_WAIT:   {dept: operating, group: traffic}
  LATE_PLACEMENT:  {dept: operating, group: rake_availability}
  ACP:             {dept: commercial, group: passenger_action}
  FOG:             {dept: external, group: weather}
```
`config/periodicity.yaml` (per coach type, with `verified:false` until confirmed):
```yaml
ICF: {trip: {every: trip}, A: {days: 30, grace: 3}, B: {days: 90, grace: 7}, IOH: {months: 9, grace_days: 30}, POH: {months: 18, grace_days: 30}}
LHB: {D1: {every: trip_or_weekly}, D2: {days: 30, grace: 3}, D3: {days: 180, grace: 15}}
```
`config/limits.yaml` — wheel diameter/flange limits per class: **leave numeric fields `null` with `VERIFY`** until sourced from IR manuals/RDSO; code must refuse to compute RUL against `null` limits and say why.
`config/depots.yaml` — seed Dhanbad (pits 17/16, 22/20, 24/22, 24/22 ICF/LHB), Gomoh (15 ICF), Barkakana (13 ICF) from the ECR PDF; other depots as `unverified` stubs.
`config/detectors.yaml`, `fleet.yaml`, `priorities.yaml` — as described above. Missing/unknown ⇒ explicit `null`, never a guess.

`agent/.env.example`
```
ECR_MODE=simulated
ECR_API_URL=https://vbhsrs.vercel.app/api/ecr
ECR_INGEST_SECRET=CHANGE_ME_32+_RANDOM_BYTES
ECR_AGENT_ID=pushpal-pc-01
ECR_CYCLE_SECONDS=30
ECR_PROVIDER=simulated
ECR_ALLOW_REAL_DATA=false
ECR_REDACTION_SALT=GENERATE_LOCALLY
```

---

## 9. NETWORK / CONGESTION LAYER (condensed; keep from v1 design)

- **Providers:** `simulated` (default; mixed pax/freight timetable on pilot corridors DDU–Sonnagar–Gaya, DDU–Patna–Jhajha, Sonnagar–Patratu–Gomoh–Dhanbad), `csv_import`, `finland` (real open data for pipeline validation; verify Digitraffic endpoints/headers), `ntes_stub` (**disabled**, interface only, legal gate).
- **Geometry/positions:** OSM Overpass cache → NetworkX graph → snapping/chainage → **estimated** positions with confidence and `position_method` (live GPS for every train is not publicly available; label clearly).
- **Analytics:** congestion per section (Railway Board bands), headway, **bottleneck attribution** (primary vs secondary delay; now tagged by dept/cause), KPIs.
- **Forecast (ML):** LightGBM quantile + conformal; always beat/compare to "carry current delay forward"; time-based splits only; leakage test.
- **Simulator (SimPy):** block sections, loops, priorities, lognormal running times, scenarios `baseline|optimized|fog|third_line|block|mech_failures|depot_delay`. **Mechanical coupling:** failure injection (6.8), late rake placement from the depot twin, adhesion-driven braking/running-time effects, detector-alarm stops.
- **Traffic optimiser (CP-SAT):** rolling-horizon meet/pass with division-boundary handoff, priority weights, stability penalty, validator, baselines FCFS and priority-greedy; recommendations with plain-English rationale.
- **Impact metric:** report each mechanical improvement (e.g., fewer brake-binding stops, faster pit turnaround) as **simulated network delay minutes saved** with Monte Carlo intervals.

---

## 10. LAUNCHER, AGENT, API

**`run_ecr.bat`** (robust for a non-expert): `@echo off`, `setlocal EnableExtensions`, `chcp 65001 >nul`, `cd /d "%~dp0"`; menu or subcommands `setup|doctor|init|run|depot|wheels|sim|train|backtest|serve|sync|export|test|all|schedule|unschedule|update`; find Python 3.11/3.12 via `py -3.12`, `py -3.11`, `python` (reject others with a clear message); create `.venv`; install requirements only when the file hash changes; copy `.env.example` → `.env` and name the keys to fill (offer to generate the secret and redaction salt); `all` = doctor → init → open dashboard → run; auto-restart on crash (max N/hour); logs to `logs\ecr_YYYYMMDD.log`; `schedule/unschedule` via `schtasks`; never echo secrets; quote paths (test with spaces).

**CLI (`python -m ecr_agent`)**: `doctor`, `init`, `run` (collect→estimate→mech→depot→analyse→forecast→optimise→redact→sync), `depot` (plan/replan a chosen depot), `wheels` (forecast + plan), `sim`, `train`, `backtest`, `sync`, `export`, `serve`.

**Sync:** HMAC-SHA256 over `"{timestamp}.{raw_body}"`; headers `X-ECR-Timestamp`, `X-ECR-Signature: sha256=…`, `X-ECR-Agent`, `Idempotency-Key`; validate schema before sending; offline SQLite queue; tenacity retry (no retry on 4xx except 429); heartbeat each cycle; `public_safe` check refuses to send if any unredacted ID is detected.

**Vercel API (`api/ecr/`)** (verify runtime/limits in Phase 0; accept legacy `KV_REST_API_*` and `UPSTASH_REDIS_REST_*` env names):

| Route | Method | Auth | Behaviour |
|---|---|---|---|
| `/api/ecr/ingest?type=network\|mech\|depot` | POST | HMAC | size < 1 MB, ±300 s timestamp, constant-time compare, idempotency (`SET NX EX 600`), `ajv` schema per type, store `ecr:{type}:latest`, capped history list, heartbeat |
| `/api/ecr/state?type=` | GET | public | latest + `age_s`; `Cache-Control: public, s-maxage=5, stale-while-revalidate=15`; CORS to site origin |
| `/api/ecr/history?type=` | GET | public | paged summaries |
| `/api/ecr/health` | GET | public | redis status, heartbeat age, schema versions |
| `/api/ecr/feedback` | POST | rate-limited | (Phase 7) accept/reject votes, sanitised |

Security checklist in `docs/SECURITY.md` (secret only in env vars, replay window, content-type check, body cap, no logging of bodies/secrets, strict validation, rate limits, minimal CORS, pinned deps, `.gitignore` for `.env`, `.venv`, `logs`, `cache`, `*.db`, `templates/real_*`). Provide `vercel dev` mock mode (in-memory store).

---

## 11. DATA SOURCES AND GOVERNANCE (`docs/DATA_SOURCES.md`, `docs/GOVERNANCE.md`)

Record for each source: URL, license/terms, rate limits, attribution, what is stored, risk. Include: OSM/Overpass (ODbL), Open-Meteo (verify), Finland Digitraffic (CC BY 4.0), published ECR/Railway Board/RDSO/CAMTECH/CAG documents (public; cite; used for norms and taxonomies only), vector-tile provider (verify). State plainly: no NTES/IRCTC/third-party scraping; no internal railway data on the public dashboard without written permission (`ECR_ALLOW_REAL_DATA`); asset IDs hashed; staff data aggregate-only; the dashboard carries a "synthetic data" badge unless every displayed value is `observed`/`user_import` and permission is recorded.

---

## 12. DASHBOARD SPEC (`/ecr/`)

Static ES-module front end matching the existing site's CSS/header/nav (read it first). **MapLibre GL** (pin version) for maps; **uPlot/Chart.js** for charts; responsive, light/dark, keyboard-accessible, reduced-motion aware. Free vector basemap with permissive terms (e.g., OpenFreeMap; verify) and correct attribution; do not hot-link OSM standard tiles for heavy use. Escape all dynamic text; no `innerHTML` with untrusted data. Demo fallback JSON with a loud "DEMO DATA" banner when the API is down.

**Always visible:** mode badge (`SIMULATED/ESTIMATED/REPLAY`), data age (amber > 2 min, red > 10 min "agent offline"), disclaimer *"Unofficial student research prototype. Not an Indian Railways/ECR/CRIS system. Synthetic/estimated data. Not for operational or safety use."*

**Tabs**
1. **Overview:** KPI strip (network + mechanical), mode, top 5 issues by simulated network delay minutes, department Pareto.
2. **Network map:** utilisation-band track colours, train markers by delay, adhesion heat layer, detector markers + coverage-gap overlay, failure markers, depot icons; search; layer toggles.
3. **Rolling Stock Health:** rake list with risk chips (brake binding, flats, WSP, hot axle, suspension), overdue schedules, top risk drivers; filter by depot/type.
4. **Depots:** per depot pit-occupancy **Gantt**, sick-line queue, rake-readiness timeline vs departures (p50/p90 bars, at-risk flags), baseline-vs-planner comparison, link to the existing Depot Portal.
5. **Wheels & Hunting:** wheel-life-to-limit distribution, per-group RUL with intervals, turn/change plan calendar, lathe load; hunting margin vs conicity chart; deep-link to the RS-HSRA lab; "model unvalidated" badge.
6. **WSP & Adhesion:** adhesion heat by section/hour, WSP activation trend, fault classes, "WSP data overdue" list, wheel-flat surge warning.
7. **Braking:** brake-binding risk ranking with drivers, 30-day cases, stopping-distance margin chart, detention KPIs.
8. **Suspension & Ride:** Wz distribution, broken-spring/dashpot open items, speed-caution list.
9. **Detectors:** inventory (verified flag), alarm feed, alarm-to-action latency, coverage-gap map, siting what-if.
10. **Departments:** delay-by-department Pareto/stacked trend with drill-down to cause; primary vs secondary delay; mechanical share trend.
11. **Scenario Lab:** baseline vs optimised vs fog vs failure-injection vs depot what-ifs (add a pit, change periodicity, add a detector, reschedule lathe), Monte-Carlo intervals, `n_runs` shown.
12. **Recommendations:** unified cards (traffic + mechanical + depot) with benefit, confidence, constraints checked, solver, and local Accept/Reject (browser storage) labelled advisory.
13. **Replay & Health:** history scrubber, agent heartbeat, queue backlog, schema versions, provenance mix.
14. **Method & Data:** sources, models, assumptions, limitations, attributions.

---

## 13. TESTING AND QUALITY GATES

- **Physics parity:** golden vectors from the existing JS (Hertz, Polach, Archard, Klingel, Sperling, braking) match Python within tolerance; monotonicity tests (wear increases with exposure; hunting Vc falls as conicity rises).
- **Wheels:** RUL never negative; refuses `null` limits; conformal coverage near nominal on synthetic truth; no-leakage splitter test.
- **WSP/adhesion:** synthetic events reproduce known adhesion index; overdue-download logic tested.
- **Depot:** CP-SAT plan feasible and validator-clean; beats FIFO on crafted instances; validator rejects injected violations (pit overlap, deadline miss, length violation); disruption re-plan within time budget.
- **Failure injection:** fixed-seed reproducibility; attribution known-answer test (A's failure delays B and C by known minutes).
- **Governance:** `redact` test proves no raw IDs/staff names leave in public mode; `ECR_ALLOW_REAL_DATA=false` blocks real imports from syncing.
- **Network:** v1 tests (schema round-trip, HMAC incl. tamper/replay/skew, estimator, bottleneck known-answer, optimiser validator, offline queue replay).
- **API:** signature, idempotency, size limit, schema failure per type; **Front end:** Playwright smoke (loads, banners, demo fallback, no console errors, tab navigation).
- Scripts: `scripts\check_all.bat` (ruff, pytest, npm test). **Per-phase gate:** all tests green, `doctor` PASS, no secrets in diff, docs updated.

---

## 14. PHASED PLAN WITH ACCEPTANCE CRITERIA

**Phase 0 — Recon (docs only).** Inspect repo and live site (stack, CSS, nav, `vercel.json`, `/depot/`, RS-HSRA JS physics), Node/Python versions, Vercel link, storage options. Write `VERIFIED_FACTS.md` (Vercel limits, Upstash/Neon env names, MapLibre version, Overpass etiquette, Open-Meteo, Digitraffic) and `ASSUMPTIONS.md`; list the physics functions to port. Ask only blocking questions (max 5).
*Accept:* docs exist; placement plan agreed; no site files changed.

**Phase 1 — Walking skeleton.** Contracts (3 schemas + examples), agent `init/doctor/run` with the simulated provider (traffic + tiny fleet), signing/sync, API with mock store, `/ecr/` Overview + Network map, `run_ecr.bat` (setup/doctor/run/all), governance redaction stub.
*Accept:* `run_ecr.bat all` → moving trains and mech KPIs on the local dashboard in < 60 s; tampered signature rejected; offline agent turns badge amber→red.

**Phase 2 — Fleet, schedules, wheels.** Synthetic fleet, periodicity engine, physics port with parity tests, wheel wear + RUL + decisions, Rolling Stock Health and Wheels tabs.
*Accept:* parity tests pass; RUL intervals calibrated on synthetic truth; null limits handled gracefully.

**Phase 3 — Coaching depot twin and planner.** Depot model from `depots.yaml`, jobs, CP-SAT + local search, validator, baselines, disruptions, readiness; Depots tab with Gantt.
*Accept:* planner beats FIFO on ≥ 50 seeded scenarios with reported intervals (or says it does not); validator catches injected faults; solve within budget.

**Phase 4 — WSP/adhesion, braking, suspension.** Adhesion index + WSP events, brake-binding risk and stopping distance, suspension/ride/hunting margin; their tabs and recommendations.
*Accept:* tests green; every output labelled `unvalidated` where relevant; no safety claims.

**Phase 5 — Detectors, failures, attribution.** Detector config and coverage-gap analysis + siting optimiser, alarm pipeline, failure taxonomy/injection, department attribution; Detectors and Departments tabs.
*Accept:* known-answer attribution passes; gap map matches spacing rules on a hand-built corridor.

**Phase 6 — Network integration and optimisation.** OSM geometry/estimator, congestion/bottleneck/forecast, traffic CP-SAT, simulator coupling (mechanical failures + depot lateness + adhesion), Scenario Lab, unified recommendations, Monte-Carlo impact reporting.
*Accept:* simulated improvement figures reported with intervals vs both baselines; honest "no improvement" outputs allowed.

**Phase 7 — Hardening.** Real Redis/Neon on the Vercel project, history/replay, feedback endpoint, rate limits, Task Scheduler, exports, Playwright suite, `RUNBOOK.md`, full docs.
*Accept:* deployed preview works end-to-end; security checklist green; governance tests green.

**Phase 8 — Optional (my approval).** Real-data pilot under written permission (WSP log or wheel measurement import), RL reprofile policy, graph forecaster, detector-siting study for ECR, Finland-provider validation, ECR PDF ingestion into configs with manual confirmation.

---

## 15. DOCUMENTATION

`README.md` (5-command quick start), `ARCHITECTURE.md`, `METHODS.md` (equations, assumptions, evaluation protocol, limitations for each mechanical model), `GOVERNANCE.md`, `SECURITY.md`, `DATA_SOURCES.md`, `RUNBOOK.md`, and a dashboard **Method & Data** page written for a railway-engineer reader (formal, precise, no hype).

---

## 16. FIRST ACTIONS

1. Read this whole file.
2. Run Phase 0 and report: site stack, repo layout, existing `/depot/` and RS-HSRA code findings, versions, proposed placement, and the physics functions to port.
3. List up to five prioritised questions. Wait for my answers before Phase 1.

*End of prompt.*
