# Indian Railways data needed (prioritised)

Purpose: replace placeholders with ECR facts so the models and optimisers stop being demonstrations. Nothing here is requested from public websites by scraping. It needs a formal route (below). Everything would be hashed (asset IDs) and aggregated (no staff names) before it leaves a machine, and stays off the public dashboard unless written permission says otherwise.

## What public data already covers (so you can skip it)
- Station passages with delay for long-distance trains, Sep 2024 (RSTGCN). Still needed: more months (a full year, especially Dec-Feb fog and Jun-Sep monsoon), **early running (negative delay)**, local/MEMU and freight trains, and the **delay cause** for each event. Those are in COA/TMS/Control charts, not on any public site.

## Minimum starter pack (one depot, 12 months), enough to start calibrating
1. Examination log for one primary depot (for example Dhanbad): rake, coaches, type, schedule (trip/A/B/IOH or D1/D2/D3), arrival time, pit and start/end time, sick-line in/out, wash.
2. En-route failure log for the same rakes: date-time, train, section, cause code, minutes stopped.
3. Schedule history: last-done date per schedule type per rake.

## Full list
| Pri | Dataset | Fields | Period and granularity | Likely system | Unlocks |
|---|---|---|---|---|---|
| P1 | En-route rolling-stock failures and punctuality loss | date-time, train no, rake link, section/station, cause (Railway Board taxonomy), stop minutes, coach type, responsible dept | 24+ months, every event | CMM / coaching unusuals / control charts | Failure rates by cause, duration level, brake-binding model |
| P1 | Station-level train running | scheduled vs actual arrival/departure, delay cause code, for ECR-run trains | 12+ months, every stop | COA / TMS / CRIS back end (by permission) | Real delay forecasting, congestion bands, bottleneck attribution |
| P1 | Depot operations | rake arrivals/departures, pit occupancy and exam start/end by schedule, sick-line in/out and reason, shunting, shift counts (aggregate) | 12+ months, every rake visit | ICMS, depot registers, DRS | Real durations for the planner, detention norms, pit utilisation |
| P1 | Schedule / IOH / POH history | per coach: last done by type, workshop in/out, overdue days | 24+ months | ICMS, CMM, workshop returns | Periodicity what-if, overdue-risk model |
| P2 | Wheel measurements | wheelset (hashed), diameter, flange thickness/height, qR, flats, turning/changing events, mileage | all UFWL/lathe records, 24+ months | UFWL logs, wheel history registers, WPMS if present | Wear rate, remaining life, lathe planning |
| P2 | WSP event logs | per LHB rake: activations, fault codes, download dates | 12+ months | WSP download files | Adhesion index, flat/shelling link, overdue downloads |
| P2 | Detector data | site list with chainage and status; WILD/HABD/ABD/MVIS alarm logs and actions | all available | Detector servers, divisions | Coverage-gap analysis, alarm-to-action latency |
| P2 | Section and timetable data | working timetable, block sections, loops, line capacity sheets, speed restrictions, blocks | current plus 12 months of TSR/block registers | Divisional control, engineering | Traffic optimiser and simulator on the real network |
| P3 | Fog and weather impact | fog-affected trains, FSD usage, fog speed restrictions, per-day | Dec to Feb, 3 winters | Divisional control | Fog scenario calibration |
| P3 | Norms and documents | current periodicity for ICF and LHB, wheel limit tables and drawings, brake power certificates, detention norms, pit lengths and sick-line capacities for every ECR depot | current versions | Manuals, RDSO/Board letters | Flip `verified` flags, remove placeholders |
| P3 | Official station and chainage list | current codes (post-renames), chainage, section | current | Divisional / Board | Replace the 2016 station file |

## How to get it (routes, in order of effort)
1. **Written permission from the competent authority** at ECR (mechanical and operating branches, with Railway Board or CRIS approval where their systems are involved), stating purpose (student research), what is requested, anonymisation, and that results are advisory and unofficial. I have not drafted contacts because I do not know the right officers. This is the key step.
2. **Supervised access.** Ask for exports to be run by depot staff and handed over as CSV/Excel, so nobody needs system credentials.
3. **Public aggregates as a stop-gap**: the ECR performance sheets, parliamentary answers (zone-wise derailment and fog tables), CAG reports and Railway Board letters listed in `DATA_SOURCES.md`. Some are blocked to scripts and must be downloaded by hand.
4. **RTI** for aggregates (for example monthly en-route failures by cause for ECR) if the above stall.

## Decision needed from you
- The RSTGCN dataset (4,735 stations, scraped from runningstatus.in) would give Indian station-level delays now, but it rests on a third-party scrape with an unverified licence. Do you want me to look for its release terms and use it only if they are clearly open?
- Which depot and which officer can sign off a starter pack?
