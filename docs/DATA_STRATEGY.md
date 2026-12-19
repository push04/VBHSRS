# Can foreign data make the models smarter? And what does Indian data add?

Short answer: yes for the *shape* of the problem, no for the *level*. Foreign data teaches how delays move, spread and decay and how long disruptions tail. It cannot tell us how many brake-binding cases ECR has, how long a Dhanbad pit exam takes, or how bad a Bihar fog morning is. Those must come from Indian data.

## 1. Three layers
| Layer | What it is | Source | Transfers across countries? |
|---|---|---|---|
| Physics | Wheel-rail contact, creep, wear, hunting, braking | Equations ported from the RS-HSRA lab (parity-tested) | Yes. Parameters (axle load, profile, adhesion) are Indian inputs |
| Structure and shape | Delay autocorrelation and time-of-day pattern, heavy-tailed disruption durations, which cause groups dominate | Real foreign data (Dutch delays/disruptions, US FRA causes) | Mostly. Use as priors |
| Level and policy | Failure rates, durations, norms, capacities, timetables, traffic mix, fog severity | ECR / Indian Railways records only | No. Must be calibrated locally |

## 2. What the foreign data has already shown (real, measured here)
- **Delay dynamics are learnable but modest.** On 40 busy Dutch stations (Sep 2023 to Feb 2024, time split, last 20% held out), LightGBM cut next-hour mean-delay error from 0.773 to 0.698 min (9.7%) versus "carry the current delay forward". That is the honest size of the gain when persistence is already strong.
- **Disruption tails are heavy.** Rolling-stock "broken down train": median 22 min, mean 43 min, p90 98 min, lognormal sigma 1.20 (n=13,307). Signal failure sigma 1.21, overhead wires 1.59, track 1.62. The old synthetic generator was far lighter-tailed. Tail shapes now come from this (`agent/config/duration_priors.yaml`), with the mean still the placeholder from `taxonomy.yaml`.
- **Rolling stock is the largest disruption group** in the Dutch archive (about 1,200 to 1,500 a month), and the mechanical failure list in US FRA data is led by roller-bearing overheating, broken rims, worn flanges and brake components. This supports the hot-axle, wheel and brake focus, but US freight is not Indian coaching stock.

## 3. How to use it without fooling ourselves
1. **Priors, not predictions.** Borrow shapes (tail sigma, autocorrelation structure, feature sets) and leave levels as parameters with `verified: false` until calibrated.
2. **Pretrain then adapt.** Train the delay model on Dutch station-hours, then fine-tune on ECR data when it exists. Express delays relative to scale (for example delay divided by the section's median delay) so the units transfer.
3. **Hierarchical updating.** Treat foreign values as the prior mean for each parameter and let ECR data pull them with its own weight (Bayesian shrinkage). With little ECR data the prior dominates and the dashboard says so.
4. **Gate before display.** A foreign-pretrained model is shown only if it beats "carry forward" and the fixed-interval baseline on an ECR holdout, using time-based splits. Otherwise the dashboard shows the baseline.
5. **Label provenance.** Every number says whether it came from physics, a foreign prior, simulation, or ECR data.

## 4. Why foreign data will mislead if used naively
- The Netherlands is dense, timetabled, high-frequency and mostly punctual. ECR is mixed-traffic (passenger and heavy freight), near capacity on key sections, and ECR passenger punctuality was reported near 47% in mid-2025 (per the ECR sheet; to be confirmed in the PDF). Delay scales and causes differ by an order of magnitude.
- Winter in Bihar and Jharkhand is fog and dew, not Dutch autumn leaves. The real Open-Meteo/ERA5 series for ECR points is therefore used for adhesion and fog, not Dutch weather.
- US FRA data is accidents above a reporting threshold, mostly freight. It shows cause ranking, not coach failure rates.
- Indian coach types (ICF, LHB) and maintenance schedules (A/B/IOH/POH, D1 to D3) have no foreign twin.

## 5. What Indian data already helps with (public, aggregate)
- Station coordinates and zone codes (datameet, 2016) for the map and graph.
- ECR monthly punctuality, annual targets and national accident totals (public PDFs) as sanity anchors for simulated punctuality.
- Taxonomy and norms from Railway Board letters (brake binding, hot axle, coaching unusuals) to keep cause codes aligned with Indian practice.
- Real ERA5 weather at ECR points for the adhesion/fog model.
These tell us the ranges the simulator must stay inside. They do not give asset-level histories.

## 6. What proper optimisation needs (cannot be inferred from foreign data)
Real arrival/departure patterns at ECR depots, real exam and sick-line durations, real failure counts by cause and train, section loading and timetable, and the actual rake-link schedule. Without them the depot and traffic optimisers remain demonstrations on placeholder inputs. See `INDIA_DATA_REQUEST.md`.

## 7. Plan when ECR data arrives
1. Import under governance (hash IDs, drop staff names). 2. Re-fit durations, rates and loading. 3. Backtest the baselines first (fixed interval, carry forward, FIFO). 4. Compare ECR-only, foreign-pretrained-then-fine-tuned, and priors-only on a held-out later period. 5. Keep the foreign component only where it wins.


## 8. Update: real Indian delay data now in the project (December 2026)
The RSTGCN dataset (September 2024, 1.28 million station passages, 354 ECR stations) lets the foreign-versus-Indian questions be tested instead of argued.
- **Level.** ECR stations: mean delay 38.5 min, median 10, 90th percentile 94; 41% of passages more than 15 min late. Dutch stations were nowhere near this, so Dutch delay levels must not be used for ECR.
- **Shape.** Both are heavy-tailed, and the next-stop delay is predictable from the current one. A gradient-boosted model beat "carry the delay forward" by 9.7% on Dutch station-hours and by 16.6% on ECR next-stop delays (held-out last 9 days; MAE 9.0 vs 10.8 min). The Indian gain is larger because delay in India builds along a run instead of being reset by a dense timetable. This supports using the foreign work for method and the Indian data for level.
- **Zones.** ECR ranks 7th of 17 zones by mean delay at its stations (KRCL, SECR and NCR are worse; WR, NWR and SWR are best). This is delay at stations in the zone, not punctuality of trains the zone runs.
- **Traffic is not the explanation.** Across 126 ECR section pairs, time lost between stops does not rise with long-distance trains per day (rank correlation -0.02) or per estimated track (0.02). Freight, local trains, failures and blocks are not in the data, so they remain candidate causes. This is exactly why the failure log and the full train-movement data in `INDIA_DATA_REQUEST.md` are the priority.
- **Still unknown.** One month cannot show seasonality (fog winters, summer heat), and clipped delays hide recovery. A transfer test (Dutch-pretrained against Indian-only) is still not run because the feature sets differ; the useful next experiment is more Indian months.

## 9. What the foreign data is for, and what machine learning is actually in the project
**Foreign data (Dutch delays, Belgian benchmark, US/EU practices):** it validates methods, not Indian numbers. The Dutch set showed that a gradient-boosted next-stop forecast beats carry-forward by 9.7%; the same method then beat carry-forward by 16.6% on real ECR rows (RSTGCN). No Dutch value is shown as an Indian result.
**Fitted on real data:** (1) fog probability, logistic regression on observed METAR visibility vs ERA5 weather, held-out AUC 0.957, fitted at Patna and Gaya only; (2) LightGBM next-stop delay forecast on Sep 2024 Indian delays; (3) rank-correlation tests (bottleneck, rain, elevation), all of which found no clear effect.
**Optimisation:** OR-Tools CP-SAT depot planner. Its benchmark is on simulated jobs (about 154 min saved over FIFO, 50 seeds), so it is a method demonstration; replay on real depot visits needs the ECR import.
**Not possible yet:** failure prediction, wheel remaining-life and cause attribution of delays, because no real Indian failure, wheel or cause data is public.
**Scenario lab:** arithmetic on measured averages (trains per day x minutes added). It is not a simulation.
