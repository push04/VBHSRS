# ARCHITECTURE_NOTES.md

Reconnaissance of the VBHSRS repository, written before any Freight Lab code (P0).
Everything below was read from the code at commit `d66dd8a`, not assumed.

## 1. What the repo actually is

The brief says "roughly 9,000 lines in the main file". Confirmed, with detail:

| Item | Fact |
|---|---|
| Main app | `index.html`, 8,705 lines, 452 KB. Inline CSS (about 1,400 lines), inline JS (three `<script>` blocks, the big one from line 2036 to about 7587, then a second from 7588 to 8700). |
| Companion script | `analytics.js` (471 lines). Loaded last. Reads globals from `index.html`. |
| Other pages | `coach.html` + `coach/*` (3D coach anatomy, own CSS/JS), `fluid-sim.html`, `documentation.html` (1,614 lines), `learn/` (10 learning modules). |
| Libraries | CDN only: Three.js r128, OrbitControls, BufferGeometryUtils, Chart.js 3.9.1. No bundler, no ES modules, no framework. |
| Build | None. `vercel.json` has `outputDirectory: "."`, `framework: null`. `package.json` has one dependency (`@vercel/analytics`). No test runner, no tests, no CI. |
| Git | `main`, clean. Remote `push04/VBHSRS`. |

## 2. How "modules and tabs" are registered

There is **no tab router**. The platform is a set of separate HTML pages, joined by header buttons in `index.html` (lines about 1493 to 1495):

```
Docs -> documentation.html     Learning Modules -> learn/index.html     Coach 3D -> coach.html
```

Inside `index.html` the Rail-Wheel Lab, Braking, Vibration and Lap panels are collapsible panels (`toggleLap`, `lapSwitchTab` at line 5914) driven by inline functions. So the natural way to add Freight Lab is a **new page `freight.html`** plus one header button. Tabs inside Freight Lab are mine to build.

`coach.html` and `index.html` both carry a phone-block notice. Freight Lab needs a policy for phones (see open questions).

## 3. Global state, units, slider binding

- State is one object: `const S = { coaches, mass (t), power (kW), af (m2), wheel (mm), ks (MN/m), conic, yaw (MNm/rad), tq (1..4), grade, v_ms, x_m, teNotch, beNotch, ... }` (line 2042). Extra fields are bolted on later (`S.r_wheel_t`, `S.hardness`, `S.kwear`, line 2113).
- `S` is a top-level `const` in a classic script. It is visible to other classic scripts as a bare name (that is how `analytics.js` uses it) but it is **not** `window.S`. A separate page cannot see it.
- Units: SI inside the solvers (`v_ms`, N, Pa, m), with display conversion at the edge (km/h, MPa, mm, tonnes). Mixed on the input side: mass in tonnes, wheel in mm, stiffness in MN/m.
- Slider binding: `UI.bind(id, key, dispId, fmt, cb)` and `rwBind(...)` write `S[key]`, update the label, then call `scheduleUpdatePhysicsDerived(cb)`. That coalesces to one `requestAnimationFrame`, then runs `updatePhysicsDerived()` which fills `lastConsts` and `lastDyn` (from `computeConstants()` and `computeDynamics(v, C)`), then `updateCharts()` rebuilds about 10 Chart.js charts.
- Chart creation goes through `createChart(id, type, data, opts)` (line 3196) with shared `CHART_FONT` and `LINE_STYLES`. Live panels rebuild on a timer (`lapLoop`, `updateBkLive`, `updateVibLive`).
- 3D scene: Three r128, `rebuildTrain()`, `createBogie()`, `createCarBody()`, `buildInfra()`, `updateThreeJS(dt, dyn)`. Built imperatively, merged by material (`mergeByMaterial`) for speed.
- Design tokens: CSS variables `--ir-blue #003FA5`, `--ir-amber`, `--status-nominal/warning/critical`, `--bg-*`, `--border-*`, `--text-*`. Fonts: Inter, IBM Plex Mono, JetBrains Mono. Freight Lab will reuse these names.

## 4. What can really be reused (the important finding)

The brief says "reuse their solvers, do not fork them". That is only partly possible, because of where the solvers live.

**Importable today (UMD, runs in browser and Node):** `learn/assets/mathlib.js` (`ML`) and `learn/assets/rail.js` (`RAIL`):

| Need | Available |
|---|---|
| RK4, linear algebra, eigenvalues, FFT, PSD | `ML.rk4`, `ML.solve`, `ML.inv`, `ML.eigvals`, `ML.eigvec`, `ML.fft`, `ML.spectrum` |
| Hertz elliptic contact, Esveld Hertz stiffness | `RAIL.hertzEllipse`, `RAIL.hertzForce`, `RAIL.hertzStiffness` |
| Polach creep force | `RAIL.polach`, `RAIL.kalkerC11` |
| Curtius-Kniffler adhesion | `RAIL.curtiusKniffler` |
| Wheelset / bogie / vehicle stability (eigen) | `RAIL.buildLateral`, `stateMatrix`, `lateralModes`, `criticalSpeed`, `wheelsetCritical` |
| Track irregularity (QN classes, synthetic) | `RAIL.trackPSD`, `trackClasses`, `synthTrack` |
| Sperling Wz, ISO weighting | `RAIL.sperlingWz`, `Wk`, `Wd`, `weightedRms`, `wzClass` |

**Inline in `index.html`, not importable:** Archard wear (line about 3417), the quick Klingel hunting speed (line about 2212), the PSD based Sperling sum (line 2757), Davis/aero drag, notch traction and braking, adhesion/braking distance, tunnel pressure waves, viaduct resonance. These are closures over `S`, written for one 16-car EMU.

So the real options are:

1. **Use `RAIL` and `ML` directly** for everything in the table above (true reuse).
2. **Mirror** the inline-only models (Archard, Klingel, Davis form) into `freight/js/physics/` as pure functions, and add a **cross-check test** that runs the same inputs through the live `index.html` in headless Chrome and asserts matching outputs. This is reuse by verified equivalence, not by import.
3. **Extract** them into a shared file and make `index.html` call it. This changes the passenger app and is the one thing the hard rules say not to risk. I recommend against it unless you approve it.

I recommend 1 plus 2.

## 5. Constraints that shape the build

- No bundler, so Freight Lab must be plain `<script>` files in the same UMD style as `rail.js`. That also keeps every physics file testable with plain Node.
- Static hosting on Vercel. A serverless function is available simply by adding an `api/` folder (no config change needed), which is where the weather proxy goes.
- No test infrastructure exists. I will use the built-in `node --test` (no dependency) for physics and data tests. Headless Chrome is installed on this machine (`chrome.exe`), so browser tests can drive it directly; `puppeteer-core` would be one small dev dependency if you allow it.
- `node_modules/` is git-ignored; `.env` is git-ignored. Good, a key never needs to enter the repo.

## 6. The SVG you supplied (`Map_of_dedicated_freight_corridors_of_India.svg`)

I rendered it. Findings, which affect the Network tab design:

1. It is a **traced bitmap** (Potrace output): 352 anonymous `<path>` elements, no ids, no `<text>`, no groups. Labels are glyph outlines. A corridor cannot be selected, recoloured or queried in the file as it stands.
2. The SVG you uploaded is a **black-and-white trace** of a coloured map. Your coloured image shows the real design: Western yellow, Eastern red, North-South blue, East-West green, East Coast purple, Southern magenta, dashed for planned sections, coloured state fills and sea. The trace lost all colour, the fills and the sea.
3. **The Western corridor (yellow) is missing from the SVG.** In the coloured map it runs Dadri, Pirthala, west through Rajasthan, Ahmedabad, Palghar, Mumbai (JNPT). Yellow went white when the image was traced, so that line vanished. Corridor colours and the WDFC line therefore cannot come from this file.
4. It is **schematic and dated** ("9 MAY 2023"). It shows a Pirthala to Itarsi to Nagpur to Vijayawada north-south spine, East Coast, East-West and Southern as approved or planned, and does not show the Dankuni to Surat announcement.
5. It is **not georeferenced**. The coordinate space is 68,590 x 87,330 units (viewBox 6859 x 8733 with a 0.1 scale transform).

What this means for "make it realtime and live":

- Best fix: you send the coloured original as an SVG or high-resolution PNG file (the image pasted in chat is not on disk, so I cannot use it as an asset). Otherwise I use the traced SVG for the India outline and states only.
- Use it as a **backdrop layer** with transparent background and a calibrated affine transform from pixel to lat/lon (fit from about 8 station anchors I can read off the render: Ludhiana, Dadri, Kanpur, Mughalsarai, Dankuni, Nagpur, Itarsi, Vijayawada). Corridor lines, stations, trains and weather badges are then drawn as **my own live SVG overlay** on top, from the GeoJSON in `data/`.
- Because the Western line is missing from the SVG, the overlay must supply WDFC geometry (corridor colours follow your coloured legend) from OSM/DFCCIL station sequence (flagged `approximate`).
- "Live" can honestly mean: live weather per station node, live simulated train position and live graphs. It cannot mean live train tracking: FOIS/NTES freight position data is behind login and the brief forbids scraping it.

## 7. Functions I plan to touch in existing files

Only **one** edit to existing files: a `Freight Lab` button added to the `index.html` header row beside `Coach 3D` (one line). Nothing else in `index.html`, `analytics.js`, `coach/`, `learn/` changes. Regression guard (section 10.5 of the brief): load `index.html` in headless Chrome before and after, dump `lastConsts` and `lastDyn` for fixed `S` presets, assert byte-identical JSON.
