# Freight Lab

Student led research project at IRIMEE. Open `freight.html`.

## What it does
- **Network and simulation**: DFCCIL schematic map and OpenStreetMap view, live weather at 16 stations (Open-Meteo, CC BY 4.0), a simulated train driven by the Rake Builder, editable stations, weather rules, route sections (gradient, speed limit, curve radius), CSV in and out.
- **Rake**: mass, tractive effort (adhesion or motor limited), Davis resistance, acceleration, steepest holdable gradient.
- **Traction and energy**: route trip with look-ahead braking, stops, dwell, regeneration, energy per km.
- **Time and operations**: timetable from the trip, cycle time, rakes needed, daily tonnage.
- **Braking and train dynamics**: stopping distance, coupler force, slack action (spring, damper, free play, brake wave).
- **Contact and wear**: Hertz ellipse, Polach creep curve, Archard wear, wear along the route.
- **Curving and stability**: unbalanced lateral acceleration, Klingel hunting, Nadal limit, lateral critical speed.
- **Track damage, Economics, Scenarios, Report, Uncertainty (Monte Carlo)**.

## Data rules
Every input has a value, source URL, source date and confidence tag (`verified`, `secondary`, `estimate`, `placeholder`). All defaults are placeholders typed in by the developer, not railway data. Enter sourced values in the tables. Entries are saved in the browser (localStorage); download the CSV to keep or share them. Nothing is sent to a server.

## Files
- `freight/js/physics/` rake, energy, braking, contact, economics, dynamics, Monte Carlo (pure functions, tested in Node)
- `freight/js/workers/mc.worker.js` Monte Carlo worker
- `data/stations.json` stations and corridor lengths in the provenance format
- `tests/` run `node tests/<file>`; `tests/smoke.js` loads the page in headless Chrome
- `api/weather.js` optional OpenWeatherMap proxy (needs `OWM_API_KEY` in Vercel); the page does not use it

## Limits
Simplified models: steady or look-ahead trip simulation, lumped-mass train, sphere or ellipse Hertz contact, linear passenger-vehicle lateral model, power-law track damage. Station coordinates are approximate. Live train positions from NTES are not imported (no public API).

## Graphs
Every graph has three buttons: **Inputs** (sliders and number boxes for several variables that drive that graph; they change the same values as the tables), **Expand** (full-screen view that keeps updating while you move the sliders; Esc closes) and **PNG**. A yellow diamond marks the current operating point. The **Live** switch at the top makes every result and graph follow the simulated train (its speed, adhesion and gradient) once a second.

## Multimodal compare (rail, road, air)
Pick cargo type, quantity, origin and destination (116 Indian airports plus the DFC stations), a wagon or trainset, a truck type and an aircraft. The tab prices and times each mode door to door, with every cost line (electricity, crew, wagon hire, wheel wear, track wear, terminals, trucks to and from terminals, diesel, tolls, tyres, driver, refrigeration, hazardous surcharge, air rate, handling, financing of cargo in transit), CO2, and checks against the reference figures found in research. Data and sources are in `data/multimodal.json` and `data/airports_in.json`; run `node tests/build_mm.js` after editing them. Many inputs are placeholders or estimates, labelled as such; hover a parameter name to see its source note.

## Rail price basis and data review
The compare tab prices rail from the published Indian Railways tariff by default (goods tariff class or container haulage table, busy season charge, surcharge, terminal charges; GST excluded for every mode) and lists the railway's own cost (electricity, crew, wagon hire, wheel and track wear) beside it. Switch with "Rail price based on". Data is in `data/rail_tariff.json`. The latest research import and its review are in `data/GEMINI_REVIEW.md`.
The simulated train on the Network tab starts only when you press Start.

## Corridors and live passenger traffic

- `data/corridors.json` (built by `tests/mk_corridors.js`): two DFCs plus nine non-DFC trunk routes (Delhi-Mumbai, Delhi-Howrah, Delhi-Chennai, Mumbai-Chennai, Mumbai-Howrah, Chennai-Howrah, Mundra-Delhi, Delhi-Ludhiana, Howrah-Guwahati). Junction positions are approximate city-centre coordinates, confidence `estimate`.
- `api/trains.js`: server proxy for a passenger-train status feed. Set `RWE_API_KEY` in the Vercel project environment variables. The key is never stored in the repo or sent to the browser. Without it the endpoint returns 503 and the page says the feed is not configured.
- The feed covers numbered passenger trains only (no freight trains, no GPS positions). The map uses train count and average delay at each junction as an indicator of path congestion, not as freight data.
