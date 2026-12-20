# Neutral-section / 110 V DC viewer: changes

Stack found: plain HTML + vanilla JS, three.js for the 3D views, a modal opened from `coach.html` (`#openNS`). The old panel was a canvas drawing in `coach/coach.js` (`drawNS`, `nsInfo`). No framework was added. The new panel is SVG and HTML and reuses the existing CSS tokens (`--blue`, `--amber`, `--surf`, dark mode).

## Files
- `coach/nsdata.js` (new): the only place facts live. Sources registry, nodes, mode states and flows, loads (Train-18 and LHB kept in separate arrays), steps, ENS state machine, why, faults, wayside, Not found list. Every fact has at least one tag (`SRC`, `GENERAL`, `NF`).
- `coach/nsfig.js` (new): component figures (pantograph, VCB with open/closed contacts, transformer with 1+4+2 windings, IGBT line converter, DC-link capacitors, VVVF inverter, motor, brake chopper, resistor grid, ACU, battery, charger, TCMS, compressor, fan, RMPU, pump, door, lamp, camera) and coach cartoons.
- `coach/ns.js` (new): state, time model, Diagram A, sidebar tabs, badges and tooltips, timebar.
- `coach/nsviews.js` (new): Diagrams B to G.
- `coach/ns.css` (new): styles, dark mode, reduced motion, narrow layout.
- `coach/coach.js`: the `ns` branch of `openModal` now calls `NSV.open`; removed `drawNS` and `nsInfo`; close handling calls `NSV.close`. Bogie lab: removed the Speed slider (it only spun the wheels at a quarter of real rate and showed no value).
- `coach/data.js`: removed "Smoke detection" and "Toilet system" from the Train-18 `nsOn` list (they belong to the LHB column).
- `coach.html`: loads the new CSS and scripts.
- `scripts/ns-data.test.js` (new): `node scripts/ns-data.test.js`, 739 checks (tags on every fact, Not found text, LHB separation, MC never feeds 110 V, no reverse flow with VCB open, formation).

## Spec corrections made
3.1 LHB items separated (Loads tab drawer, with the re-verify note). 3.2 water pump stays off with the 60 s note. 3.3 110 V bus drawn from TC aux winding → ACU → BN bus, battery and charger in the DTC lane; MC never feeds it. 3.4 per-BU sequencing (timeline and train strip). 3.5 one mode at a time; "Apply brake in section" shows chopper braking with "Regeneration unavailable: no OHE connection" and a Not found chip. 3.6 each mode has its own Overview text; Motoring shows no neutral-section text.

## Diagrams
A power schematic (per mode and per scrubber phase) · B auxiliary power zoom · C per-BU timeline with 16-coach strip, 20 s / 60 s comparison · D wayside, pantograph close-up, VCB-failure toggle, section types, phasor · E ENS state machine (click a state to jump A and the timeline) · F load matrix · G four-mode comparison. Diagram H (DC-link trace) is not built: it is optional, it is a chart, and it could not be shown as anything but illustrative.

## Decisions to review
- BU4 is drawn mirrored (MC-TC-MC-DTC) so a DTC is at the tail; pantograph positions come from the formation, so BU spacing is 96, 96, 72 m rather than a flat 96 m. Tagged GENERAL.
- Items on the 110 V DC list of T18-PROP but not named on slide 47 are shown as on "(inferred)" with an asterisk.
- Timeline lead, lag, ramp and restart values are editable placeholders (20 m, 20 m, 1 s, 3 s). The "illustrative · GENERAL" chips were removed on request; the figures remain placeholders.
- Later rakes: every in-section state is Not found except the toilet-water pause, which the deck says is fixed.
- Sine filter and output contactor in B are drawn as the brief specifies (GENERAL).

## Not found (left open)
ENS timing logic · whether electric braking is allowed in the dead zone · gen-1 battery chemistry, Ah and discharge time · BN versus BD definition · whether pantograph-swap recovery applies to Train-18 · a primary ICF/RDSO ENS manual · board spacing for the breaker-open and breaker-close boards.

## Verification
Headless Chrome screenshots of every view at 1470×830 and 1000×700, light and dark, no script errors. Screenshots are not committed. Not tested on a real device, and the full `coach.html` (WebGL) page was not loaded in a browser; only a harness with the same modal markup.

## TC roof view, theme toggle, wording
- New view "H · TC roof" (coach/nsroof.js, coach/nsroofdata.js): OHE, pantograph parts, insulators, HV hook-up, VCB, ADD, ORD and pneumatic control box, from the supplied manual, figure and photo. Source badges and "Not found" markers are not shown in this view or elsewhere in the panel.
- Dark / light button in the modal header.
- A depot-deck abbreviation was removed from the UI text and the panel source registry (now "depot deck").
- IRICEN monograph: its basic-unit text ("DTC-TC-MC-TC in end BU") disagrees with its own figure (DTC-MC-TC-MC); the figure is followed.
