# Review of the Gemini research output (data/gemini data.txt)

Reviewed 14 December 2026. Loader: `node tests/load_gemini.js`, then `node tests/build_mm.js`.

## Rule applied
Every loaded value is tagged **secondary** or lower. The research output labels many values "verified", but several of those cite Scribd copies, blogs or aggregators, and the project team has not opened the cited PDFs. A value becomes **verified** only after someone reads the primary document and records the page.

## Arithmetic that was re-checked and holds
- Delhi to Mumbai worked rail example: base freight 1,817.50 x 4,106 t = 74,62,655; busy season 15%, surcharge 5%, terminal 40 per tonne, GST 5% all reproduce 96,34,166 and 2,346.36 per tonne. Container line: 29,330 x 90 TEU = 26,39,700.
- Yield 173.34 paise = 1.7334 per net tonne-km. Rail CO2: 6.50 kWh x 0.727 x 1.622 = 7.66 g per net tonne-km. Mean rail circuity of the eight pairs: 1.258.
- Both worked examples are now unit tests (`tests/mm.test.js`); the tool's tariff comes within 2% of them (the gap is straight-line interpolation between the published slab rates).

## Problems found
1. **Wagon hire was 36 times too low.** The old default was 3,000 per rake per day; the Railway Board interchange rate is 1,858 per wagon per day (about 1,08,000 for a 58-wagon rake). Fixed.
2. **The 12-wheeler payload of 28 t exceeded its legal gross weight of 35 t.** Set to 25 t (TERI average for the class). The 40 t payload on the 55 t trailer is an upper bound; TERI observed 27 t on average.
3. **The old rail price was operating cost, not what a shipper pays.** The tool now prices rail from the published tariff by default and shows the railway's own cost (electricity, crew, wagon hire, wheels, track) beside it.
4. **Truck mileage was one value for all trucks.** Now per class from TERI: 4.63, 3.03, 3.03, 2.35 km per litre. This makes the heaviest truck 67 per km, 5% above the blog band of 38 to 64 (a blog example uses 3.0 km per litre). Both are kept and shown.
5. **Air door-to-door is probably understated.** Surveyed average is 72 per tonne-km; the tool gives 41. Carrier rate (37 per kg) matches Air India's 100 kg tier (32 to 57). The gap is surcharges, documentation and security, which the survey includes and only some are modelled.
6. **Some figures cannot be checked from here.** Items dated after mid-2026 (Railway Board circulars RC 11 and 12 of 2026, the December 2026 diesel price of 95.20, the WDFC dedication on 8 September 2026, the 2026 toll factor) are reported only by the research output.
7. **Airport tonnage is mixed in year and quality.** Delhi "about 1 million" (approximate), Bhubaneswar from a blog (set to estimate), Ahmedabad is FY2019-20. Bengaluru keeps the FY2023-24 press figure of 439,524; the research output says over 500,000 for FY2024-25 without an exact number.
8. **Class mapping is a modelling choice.** The tariff class for each cargo type (general 130, bulk 145, petroleum and hazardous 180, automobiles 200 placeholder) follows the worked examples and is not a published rule. Class ratios were read at one distance slab and assumed constant.

## Loaded
Rail: speed 23.4 (37 on the dedicated corridors), wagon hire, crew allowance and pay, busy season, surcharge, terminal, container handling, container tariff table, goods tariff anchors and class ratios, wagon specs and rake sizes for 9 wagon types. Road: per-truck mileage and toll, diesel 95.20, 325 km per day. Air: add-on charges, handling, 1,580 g CO2, ATR 72F and A330F. Emissions: rail 10.6, diesel 3.19 (well to wheel). Finance: 9.06%. Distances: 7 listed city pairs plus mean circuity. Airports: operators and cold storage for 13, tonnage for 8. Benchmarks: IR yield, DPIIT road, rail and air averages, Air India rate.

## Not loaded (not found, or not usable)
DFCCIL per-tonne-km track access charge (none is published for shippers; internal charge only), locomotive hire or purchase cost per day, individual locomotive energy figures, wheel life in km, track maintenance cost per 1,000 GTKM, brake ratios, road hazardous surcharge, cold-chain rates per kg, value of time in India, state-wise traction tariffs beyond three states, per-airport domestic cargo for most airports, and the Sonnagar to Dankuni and station chainages.
