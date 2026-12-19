# Data sources register (ECR-OPT)

Everything consulted, with licence, status and use. "Verified" means I read the licence or terms page myself. Dates are 2026-12-19 unless stated. Nothing here is ECR asset-level data. Attribution lines for the dashboard are at the end.

## A. Downloaded and used (real, open, NOT Indian except C4)

| # | Source | URL | Licence / terms | What was taken | Used for |
|---|---|---|---|---|---|
| A1 | Rijden de Treinen, train services archive (NL) | https://www.rijdendetreinen.nl/en/open-data/train-archive ; files `https://opendata.rijdendetreinen.nl/public/services/services-YYYY-MM.csv.gz` | CC BY 4.0 (verified on page). Credit "Rijden de Treinen". | 2023-09 to 2024-02: 10,735,548 stop records, aggregated to 1,752,909 station-hours (551 stations) | Network delay forecasting backtest; pipeline validation; autumn/winter delay dynamics |
| A2 | Rijden de Treinen, disruptions (NL) | https://www.rijdendetreinen.nl/en/open-data/disruptions ; `https://opendata.rijdendetreinen.nl/public/disruptions/disruptions-YYYY.csv` | CC BY 4.0 (verified) | 2019 to 2025, cause, cause group, duration | Disruption-duration shape priors (`agent/config/duration_priors.yaml`, `docs/real_disruption_shapes.csv`); cause mix by month |
| A3 | FRA Form 54, Rail Equipment Accident/Incident Data (USA) | API `https://data.transportation.gov/resource/85tf-25kj.csv` (dataset id 85tf-25kj); metadata `https://data.transportation.gov/api/views/85tf-25kj`; cause codes: https://railroads.dot.gov/forms-guides-publications/guides/train-accident-cause-codes | Public domain U.S. Government work (`licenseId USGOV_WORKS`, https://www.usa.gov/government-works) (verified in dataset metadata) | 225,826 rows (1975 to 2026), 155 columns. The bulk CSV export link is deprecated, so it was paged through the API | Mechanical cause taxonomy and relative frequencies (`docs/real_fra_mech_causes.csv`). US, mostly freight |
| A4 | datameet/railways (INDIA) | https://github.com/datameet/railways (files `stations.json`, `trains.json`, `schedules.json`) | README states CC0 (verified). GitHub metadata shows no licence file. Data gathered about 2016 | 8,990 stations with coordinates and zone, 5,208 trains, schedules. 190 ECR stations saved in `agent/config/stations_ecr.json` | Real station coordinates for the map and graph. Old: renames since 2016 are missing (Mughal Sarai is now DDU) and main junctions often lack a zone tag |
| A5 | Open-Meteo Historical Weather API (ERA5 reanalysis) | https://open-meteo.com/en/docs/historical-weather-api ; terms https://open-meteo.com/en/terms ; licence https://open-meteo.com/en/licence | CC BY 4.0 data. Free API for non-commercial use, under 10,000 calls/day (verified on search result; read terms again before any commercial use) | Hourly 2015 to 2025 for PNBE, GAYA, DHN, GMO, BJU, DDU(MGS): temperature, humidity, dew point, precipitation, cloud, wind. `visibility` is returned empty, so a fog-risk index is derived | Fog and dew (low-adhesion) driver for the WSP/adhesion module; real replacement for the synthetic weather table |

## B. Identified, licence looks open, not yet downloaded

| Source | URL | Notes |
|---|---|---|
| Fintraffic Digitraffic rail (Finland) | https://www.digitraffic.fi/en/railway-traffic/ ; terms https://www.digitraffic.fi/en/terms-of-service ; dataset https://avoindata.fi/data/en/dataset/digitraffic-rautatieliikenne | CC BY 4.0. Train history endpoint `rata.digitraffic.fi/api/v1/trains/history/` (2019 release note). Send a `Digitraffic-User` header. Some infrastructure data is being withdrawn by end of 2026 |
| SBB Ist-Daten (Switzerland) | https://data.sbb.ch/explore/dataset/ist-daten-sbb ; terms https://data.sbb.ch/conditions ; daily files at data.opentransportdata.swiss | "Open use, must provide the source". Not confirmed as a CC licence |
| Network Rail historic delay attribution (UK) | https://www.networkrail.co.uk/ (open data feeds page); dataset on https://raildata.org.uk ; explainer https://www.networkrail.co.uk/wp-content/uploads/2021/05/Explanation-of-historic-attributed-delays.pdf | Data feeds licence, free reuse with conditions (full text not read). Best foreign analogue of cause-coded delay minutes (Delay Attribution Guide codes) |
| Darwin / HSP (UK) | https://www.nationalrail.co.uk/developers/darwin-data-feeds | Needs Rail Data Marketplace sign-up and click-through terms |
| OpenStreetMap railway geometry (India) | https://download.geofabrik.de/asia/india.html ; Overpass | ODbL (from general knowledge; not confirmed in search results, check https://www.openstreetmap.org/copyright). For track geometry in Phase 6 |
| TU Berlin freight-wagon wheel-flat vibration | https://depositonce.tu-berlin.de (record via search; also https://zenodo.org/records/8241764 and https://zenodo.org/record/3898942 appeared, not checked which is which) | Licence not checked |
| IEEE DataPort axle-box acceleration (high-speed track) | https://ieee-dataport.org/documents/rail | Licence and labels not checked |
| Mendeley Data: scaled railway rig wheel-wear dataset | https://data.mendeley.com/datasets/pz9s2ph94d | Laboratory 1:20 scale, images plus dynamics; low relevance |
| arXiv 2101.03497, wheelset RUL multi-task (WILD-based dataset, 2,459 obs x 110 features) | https://arxiv.org/pdf/2101.03497 | Check the paper for a data-availability statement |
| Dataful.in, Ministry of Railways series (consequential train accidents by year and type) | https://dataful.in/datasets/?organisation=137 | Aggregate only. Terms not checked |

## C. Indian public documents (aggregate facts, read manually; not machine data)

| Source | URL | What it gives | Status |
|---|---|---|---|
| data.gov.in, Indian Railways Train Time Table | https://www.data.gov.in/catalog/indian-railways-train-time-table | Schedule only, no delays. Licence unconfirmed (catalog page did not render). Likely older than current timetables | Check manually |
| ECR "Coaching Operation" performance sheets | e.g. https://ecr.indianrailways.gov.in//uploads/files/1704781980770-ECR%20Coaching%20Operation%202022-2023%20(December-2023).pdf ; https://ecr.indianrailways.gov.in//uploads/files/1751961229453-web%20May.pdf | Monthly punctuality for Mail/Express and Passenger (the July 2025 sheet reported about 80.5% and 47.4% per search extraction, to be confirmed in the PDF) | Public PDFs; to be parsed manually |
| ECR MOU 2024-25 highlights | https://ecr.indianrailways.gov.in/cris//uploads/files/1745480963903-ECR%20MOU%202024-2025%20upto%20March%202025.pdf | Division-level targets | Not parsed |
| ECR depot activity PDF (Dhanbad, Gomoh, Barkakana pits) | referenced in the master prompt; not re-fetched | Source of `agent/config/depots.yaml` | VERIFY values against the PDF |
| Railway Board mechanical letters | brake binding cases Apr 2024 to Feb 2025 `https://indianrailways.gov.in/railwayboard/uploads/directorate/mec_engg/2025/24_02_2025%20Brake%20binding%20cases%20reported%20since%20April%2024%20to%20Feb%2025.pdf` (returned 404 to a script); hot-box control `.../mech_engg_pu/downloads/2023/reg%20Control%20of%20online%20cases%20of%20Hot%20Boxes.pdf`; coaching and freight unusuals MoM `.../mec_engg/2024/MOM%20for%20VC%20held%20on%2023_10_2024%20reg%20Coaching%20and%20Freight%20Unusuals%20dated%2024_10_2024.pdf` | Context for brake-binding and hot-axle priorities | Download by hand |
| Parliament answers (Lok Sabha / Rajya Sabha) | Lok Sabha AU4451 (20.08.2025, derailments by zone and cause) https://eparlib.sansad.in/bitstream/123456789/2996197/1/AU4451_dPiRgO.pdf ; AU2300 (zone-wise derailments, 5 years) https://eparlib.nic.in/bitstream/123456789/2501393/1/AU2300.pdf ; Rajya Sabha https://rsdebate.nic.in/bitstream/123456789/750278/1/PQ_265_02082024_U1403_p424_p426.pdf | Consequential train accidents 135 (2014-15) to 31 or 40 (2023-24/2024-25), broad cause classes. Zone-wise fog delay counts for 2009-11 (ECR 27,894 Mail/Express late terminating in 2009-10, per search extraction) | Automated fetch was blocked (timeouts, an HTML block page). Open in a browser |
| CAG audit reports | ICMS IT audit (Report 32 of 2016); Traction and Rolling Stock (Report 35 of 2022) https://cag.gov.in/uploads/download_audit_report/2022/7-Chapter-3--Traction-and-Rolling-Stock-06437ec4e53ba53.03521093.pdf ; Report 15 of 2025 https://cag.gov.in/uploads/download_audit_report/2025/Final_Report-No.-15-of-2025-(Railways)-ENG,digitize--signed-068a8522d0cd480.14636815.pdf ; punctuality study https://saiindia.gov.in/uploads/research_paper/RES-220900-Peer-Reviewed-Case-Study-on-Punctuality-20230807-052050-1-068f0789872b9a1-57988873.pdf | ICMS data-quality issues, sick-line detention without norms (wagons), punctuality methodology | Read, not mined |
| MoSPI Statistical Year Book (railways chapter) | https://www.mospi.gov.in/sites/default/files/Statistical_year_book_india_chapters/railways_0.pdf | National aggregates | Not mined |

## D. Looked at and NOT used (and why)

| Item | URL | Reason |
|---|---|---|
| RSTGCN dataset of Indian station-level delays | https://arxiv.org/abs/2510.01262 | Authors scraped runningstatus.in (a third-party site). Release licence not verified. Conflicts with the project rule against third-party scraping. Decision for the project owner, see `INDIA_DATA_REQUEST.md` |
| Hugging Face "Indian Railway Failure Detection & Maintenance (100K)" | https://huggingface.co/datasets/shambhuraje/Indian_Railway_maintance | CC BY 4.0 but its own card says "synthetic yet realistic". Not real data |
| Apify / Kaggle IRCTC scrapers | https://apify.com/jungle_synthesizer/indian-railways-timetable-scraper ; https://baselight.app/u/kaggle/dataset/bhavyarajdev_indian_railways_schedule_prices_availability_data | Scraped from IRCTC/NTES. Not used |
| NTES, IRCTC, runningstatus.in, railyatri etc. | n/a | No scraping of third parties (master prompt rule) |
| Scribd copy of Railway Year Book 2020-21 | https://www.scribd.com/document/619507865/Year-Book-2020-21-English | Not an official copy. Use the Ministry's own PDF if needed |
| News reports on fog delays | various | Anecdotal; not data |

## E. Attribution lines (shown in the Method tab when the data is used)
- "Delay and disruption data: Rijden de Treinen (rijdendetreinen.nl), CC BY 4.0."
- "Accident data: U.S. Federal Railroad Administration Form 54, public domain."
- "Station data: datameet/railways, CC0."
- "Weather: Open-Meteo.com, ERA5 reanalysis (Copernicus), CC BY 4.0."

## F. Local storage
`agent/data/real/` and `agent/data/synthetic/` are git-ignored (hundreds of MB). `agent/scripts` equivalents: `scripts/fetch_real.sh`, `scripts/fetch_weather.py`, `scripts/real_ingest.py`.

## G. Added for the live map (browser-side, no key)
| Source | Use | Terms |
|---|---|---|
| OpenStreetMap tiles, https://tile.openstreetmap.org | base map | ODbL data; attribution shown; light use only (tile usage policy) |
| OpenRailwayMap tiles, https://www.openrailwaymap.org | track overlay | OSM data, CC BY-SA; light use |
| RainViewer, https://www.rainviewer.com/api.html | optional live radar | Free public API; attribution shown |
| Open-Meteo forecast API, https://open-meteo.com | live weather per station and per clicked point | Free for non-commercial use, CC BY 4.0 |
| Leaflet 1.9.4 (vendored in `ecr/vendor/leaflet`) | map library | BSD-2-Clause |

## H. Added in the traffic and fog work (December 2026)
**Downloaded and used**
| Source | What | Terms | Where used |
|---|---|---|---|
| OpenStreetMap via Overpass API (https://overpass-api.de), `railway=rail` ways without `service` tag in lon 82.0-88.6, lat 22.3-27.9; 11,648 ways, about 22,700 km of track geometry | track geometry, `electrified`, `gauge`, `usage`, `bridge`/`tunnel` tags | ODbL, attribution required | parallel-track count and electrification estimate per section (`ecr_agent/real/osm.py`). `maxspeed` and `tracks` tags are almost never present (299 of 11,648 ways have maxspeed), so they are not used |
| Iowa Environmental Mesonet METAR archive (https://mesonet.agron.iastate.edu/request/download.phtml), airports VEPT Patna, VEGY Gaya, VERC Ranchi, VEBN Varanasi, 2015-2025 | observed visibility, temperature, dew point, weather codes | free public archive; light use | fog climatology and a check of the fog heuristic (`ecr_agent/real/fogcheck.py`) |

**Identified, not used (reasons)**
| Source | What it is | Why not used |
|---|---|---|
| Kaggle "Indian Railways Train Delays Dataset 2025" (https://www.kaggle.com/datasets/naijilaji/indian-railways-passenger-train-delays-dataset) | aggregated per train-station average delay and on-time %, listed CC0 | Kaggle needs a login to download, and the data comes from a scrape of a third-party site, so its licence claim is unverified |
| Kaggle "Indian Railways Delay Dataset" (RXYDENXD) and related GitHub projects | daily stop-level delays, 8 Feb 2025 to 7 Feb 2026, tens of millions of rows | scraped from etrain.info; terms unverified |
| Hugging Face `jananisrik/indian-railways-runs` (https://huggingface.co/datasets/jananisrik/indian-railways-runs) | per-train stop-level delays | provenance and licence not established |
| RSTGCN dataset (arXiv 2510.01262) | 4,735 stations, 1.28 M records from runningstatus.in | scraped; release location not found; same open question as before |
| RIDE (arXiv 2606.05070) | Belgian rail: 94.5 M train events plus weather, 2023-2025 | foreign; useful as a second source of delay shape and for the foreign-pretraining test, not for ECR levels. Not downloaded yet |
| Dataful (https://dataful.in/datasets/?organisation=137) | Indian Railways Year Book series: punctuality index 2011-12 to 2024-25, accidents, train safety index | national annual aggregates; some downloads need an account |
| Indiastat zone-wise accident and equipment failure tables | zone-wise tables | paid or login-gated aggregator |
| IMD Fog Warning portal (https://dss.imd.gov.in/dwr_img/GIS/fogwarningportal/main.html) | fog warnings with a railway station layer | no download found |
| Parliament written answers on fog-safe devices (29,489 as of 31 Dec 2025) | aggregate counts | fetched by hand only; government sites blocked scripts earlier |

## I. Real Indian delay data (used from December 2026)
| Source | What | Terms checked |
|---|---|---|
| RSTGCN "Indian Railway Network and Delays" (licence found: **CC BY-SA 4.0** on the IIT Kharagpur DataHub listing; the GitHub repo itself states none), https://github.com/KoyenaChowdhury/RSTGCN (also https://datahubkgp.org/datasets/79deb8a0a7d361bb4f27); paper: K. Chowdhury, P. Koley, A. Chakraborty, S. Ghosh, "RSTGCN: Railway-centric Spatio-Temporal Graph Convolutional Network for Train Delay Prediction", IEEE T-ITS, https://arxiv.org/abs/2510.01262 | 1,282,325 station passages of 3,892 trains at 4,735 stations in 17 zones, 1-30 September 2024; station-zone map; route and edge lists | The paper says the dataset "is available for research purposes"; the repository README says it is "intended for research and development". The repository has **no licence file**. The authors say the data comes from runningstatus.in (a third-party site), so the upstream terms are unknown. Used here for a non-commercial student research prototype with citation. Raw files stay on the local PC (git-ignored); only aggregates (`ecr/data/real_india.json`) are published. If the authors or the site object, delete `agent/data/real/rstgcn` and `ecr/data/real_india.json`. |
| Kaggle Indian Railways delay datasets | see section H | Not checked in detail: Kaggle needs a login to download, so I could not read or fetch them. Not used. |

Known limits of the RSTGCN data (also shown in the dashboard): one month in the monsoon, delays clipped at zero, identical arrival and departure delay columns, long-distance trains only, third-party origin.

## J. Live delay feed (optional, December 2026)
| Source | What | Terms read |
|---|---|---|
| RailRadar API, https://railradar.in/docs/station-live-board (terms: https://railradar.in/terms) | live arrivals/departures with `delayMinutes` per train for a station | Independent third party, "not affiliated with Indian Railways, CRIS or IRCTC". Free plan 500 calls per billing period. "You may show API data in your own apps and websites. You may not resell it, redistribute it in bulk." Key must stay on the server. Used only on demand via `api/ecr/live.js`; nothing is stored or republished |
| RailCore (https://railcore.tech/docs) | similar keyed API, free tier 500 calls/month, 100/day, evaluation and personal projects only | read, not integrated |
| TrainTrack, Railway Engine, RailKit, IRCTC.dev | other third-party APIs | not read in detail, not used |
| NTES / IRCTC / enquiry.indianrail.gov.in | the official sites | no public API; automated access not used |

## K. Accidents, elevation and sources considered but not used (December 2026)
| Source | Use | Licence / reason |
|---|---|---|
| Wikipedia, List of railway accidents and incidents in India (https://en.wikipedia.org/wiki/List_of_railway_accidents_and_incidents_in_India), fetched through the MediaWiki API | 13 Bihar and Jharkhand rows (date, deaths when stated, cause text as written), positions from the Wikipedia coordinates of the linked page (approximate). Map layer and Data tab | CC BY-SA 4.0. A list of notable accidents only: no rate, no trend, not an official finding |
| Open-Meteo elevation API (Copernicus DEM GLO-90) | elevation of 260 stations; test of elevation against delay (no link found, rho -0.10, p 0.40) | CC BY 4.0. 90 m grid: a proxy for flood exposure, not a flood record |
| Dataful accident tables, Lok Sabha / Rajya Sabha answers (https://dataful.in/datasets/18183, eparlib.sansad.in, rsdebate.nic.in) | national totals by year and broad cause only | not used: national level cannot inform an ECR section model; Dataful licence not confirmed; PDFs need manual download |
| Stanford / Earthworks India railroad stations | station points | not used: academic and non-commercial only, redistribution needs permission; datameet already gives coordinates |
| Kaggle / Hugging Face scraped railway sets | delays, maintenance text | not used: scraped from NTES-type sites, no licence, or login-gated |
| Belgian RIDE benchmark (arXiv 2606.05070) | method comparison | not downloaded |

## L. Community datasets used locally at the owner's instruction (December 2026)
The project owner chose to use community datasets whose rights are unclear and to settle licensing later. Raw files stay in the git-ignored `agent/data/real/` and are never published; the dashboard shows aggregates only and labels the data "community, origin unverified".
| Dataset | Licence declared | Notes |
|---|---|---|
| Hugging Face `pjay-in/indian-railways-delays` (https://huggingface.co/datasets/pjay-in/indian-railways-delays) | CC BY 4.0 (uploader). Config 2025-02-08_2026-02-07 is converted from Kaggle `rxydenxd/indian-railways-delay-dataset` (MIT, origin unstated); config 2026-10-10_ was collected from NTES by the uploader | 23.3M arrival rows used, 1.79M at ECR stations. Upstream NTES rights are not established: this is the open licensing item |
| Hugging Face `therajasekhar/india-public-railway-stations` | "other" (GatiShakti + Indian Railways) | zone and division for 25,914 stations; ECR division codes DNR, SPJ, DHN, SEE, DDU, MGS |
| Hugging Face `yadavsaurabh/indian-railways-runs` (GPL-3.0, 100M+ rows, ~2.4 GB) | GPL-3.0 | not downloaded: the pjay-in set already covers a full year; can be added if more history is wanted |
| Hugging Face `*/Indian_Railway_maintance` | CC BY 4.0 | **synthetic** by its own description, so not used: the dashboard shows real data only |
| Kaggle `rxydenxd/indian-railways-delay-dataset` | MIT | reached through the converted Hugging Face copy; direct download needs a Kaggle login |
Result worth noting: over Feb 2025 to Feb 2026 ECR has the highest mean arrival delay of the 16 zones in this data (52.1 min), peaking October to December. This depends on a dataset of unverified origin and one year, so treat it as a lead, not a finding.

## M. IndianRailAPI tested and not used for delays (December 2026)
`https://indianrailapi.com/api-collection` (student and academic use only, "not for commercial apps"). With the owner's student key, tested once each against `https://api.indianrailapi.com/api/v2/` (the web host `indianrailapi.com` returns the website, not the API):
- `StationCodeToName` works (note: its `longitude` and `latitude` fields are swapped).
- `LiveStation` (PNBE, NDLS) and `LiveTrainStatus` (12301, 12302): every one of 30 + 30 + 8 + 8 rows is "On Time" with expected equal to scheduled, platform "1" for every train, and the response says "served via schedule repository". That is the timetable labelled as live, not running data.
- Decision: not used as a delay source, because the dashboard shows real data only. The key is not stored in the repository. Re-test if a paid tier is ever bought.

## N. Official NTES link-out
The Live tab builds a link to the official NTES spot-train map (`https://enquiry.indianrail.gov.in/mntes/TrnMap?opt=map&subOpt=spot&trainNo=..&jStation=..&jDate=DD-Mon-YYYY&arrDepFlag=D&from=N`, pattern taken from a link supplied by the project owner) from a train number, journey start station and date. It opens in the reader's own browser; the site and its server never request NTES, so there is no scraping and no stored NTES data. The parameter meanings (journey start station, date) are inferred from that one link: verify against NTES if a result looks wrong.

Tested once (manual, honest user-agent, no workaround): a plain GET of that URL for train 13237 from PNBE returned `405 HTTP method GET is not supported by this URL`. NTES's own script (`mntes.js`) submits forms by POST, so the panel now POSTs the same fields from the reader's browser. Whether NTES accepts a cross-site POST (it may require its own session or token) is unverified: if the new tab shows an error, use NTES directly (enquiry.indianrail.gov.in/mntes) and treat the link-out as not working.

## O. NTES live reader (server side, opt-in)

`api/ecr/ntes.js` reads one train run at a time from the public NTES spot-train page (`mntes/TrnMap`, POST) and parses the data arrays embedded in it (`train`, `cStn`, `myStns`, `runInfo`): current position and, per stop, the expected/actual arrival and departure with delay. Provenance: `observed` (NTES, read on request).

- **Off by default.** Set `ECR_NTES_ENABLED=true` to turn it on. Sign-in with a depot account is always required.
- **Polite:** one upstream call per train/date per 5 minutes (cached), at least 2 s between calls, a daily cap (`ECR_NTES_DAILY_MAX`, default 300), an honest user-agent, no scheduled crawling.
- **Stops on any block:** an HTTP error, a CAPTCHA page, a timeout or a changed layout pauses reads for 30 minutes. It never solves, avoids or retries around a CAPTCHA or block.
- **Other NTES pages (tested once each, not wired in).** Without a session they return an empty 200. NTES's own front-end first calls `GetCSRFToken` (same session cookie) and adds that one-time token to the form; with it, one manual test each returned real data: Live Station (board of trains with scheduled/expected time and delay, platform), Train Running full route (`fullR`: every station including non-stopping ones, km, platform, arrival/departure with delay), Average Delay (per-station average arrival/departure delay for a train). Exceptional Trains answered "ERR000 User Input Invalid" for the type I guessed, so its allowed values are unknown. No CAPTCHA appeared. Only the spot-train reader is built into the API.
- **Terms:** the NTES terms of use for automated reads are unconfirmed. Anyone who deploys or forks this is responsible for checking them. CRIS permission is recommended.
