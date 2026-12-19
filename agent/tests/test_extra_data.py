"""Offline tests for the Wikipedia accident parser and the elevation join (no network)."""

import json

from ecr_agent.real import accidents, terrain

WT = """
=== 2014 ===
* 25 June &ndash; Four people were killed and eight were injured after the [[Dibrugarh Rajdhani Express]] derailed near [[Chhapra]] in [[Bihar]].<ref>{{cite news|title=x}}</ref>
* 1 May &ndash; A bomb at [[Chennai Central]]; nothing in the target states.
== Table ==
|-
| [[Bihar train derailment|6 June 1981]]
|
* [[Mansi]]-[[Saharsa]] Passenger
| Over [[Bagmati River]] near [[Mansi Junction railway station|Mansi]], [[Bihar]]
| 235
| Derailment over a bridge
"""


def test_parse_keeps_only_target_states_and_drops_refs():
    rows = accidents.parse(WT) + accidents.parse_bullets(WT)
    assert {r["date"] for r in rows} == {"1981-06-06", "2014-06-25"}
    b = next(r for r in rows if r["year"] == 2014)
    assert "ref" not in b["cause"].lower() and "cite" not in b["cause"]
    assert "Bihar" not in b["_links"] and "Chhapra" in b["_links"]
    t = next(r for r in rows if r["year"] == 1981)
    assert t["deaths"] == 235 and t["state"] == "Bihar"


def test_terrain_joins_elevation_and_tests_delay(tmp_path):
    st = [{"code": f"S{i}", "name": f"S{i}", "lat": 25 + i / 100, "lon": 85} for i in range(30)]
    ind = {"stations_ecr": [{"code": f"S{i}", "lat": 25 + i / 100, "lon": 85, "n": 200, "mean": 30.0 + i} for i in range(30)]}
    bp, ip, cp = tmp_path / "b.json", tmp_path / "i.json", tmp_path / "e.json"
    bp.write_text(json.dumps({"stations": st, "sources": []}))
    ip.write_text(json.dumps(ind))
    cp.write_text(json.dumps({f"S{i}": 40 + 5 * i for i in range(30)}))  # cache complete: no network
    r = terrain.run(bp, ip, cp)
    assert r["available"] and r["stations"] == 30 and r["spearman"] > 0.9
    assert json.loads(bp.read_text())["stations"][3]["elev_m"] == 55
    assert "terrain_effect" in json.loads(ip.read_text())


def test_hfdelays_aggregate_and_station_codes(tmp_path):
    import pandas as pd

    from ecr_agent.real import hfdelays

    g = pd.DataFrame({"delay": [0.0, 10.0, 20.0, 40.0]})
    a = hfdelays.agg(g)
    assert a["n"] == 4 and a["mean"] == 17.5 and a["pct_over_15"] == 50.0
    d = tmp_path / "hf_stations" / "data"
    d.mkdir(parents=True)
    pd.DataFrame({"entity_uid": ["railway:PNBE:1", "railway:HWH:2"], "station_name": ["a", "b"], "division": ["DNR", "HWH"], "railway": ["ECR", "er "]}).to_parquet(d / "railway_stations.parquet")
    st = hfdelays.stations(tmp_path)
    assert st.loc["PNBE", "zone"] == "ECR" and st.loc["HWH", "zone"] == "ER"


def test_congestion_density_pairs_and_fixed_effects():
    import numpy as np
    import pandas as pd

    from ecr_agent.real import congestion as c

    rows = []
    for i, (tn, t, dl) in enumerate([("1", 0, 5.0), ("2", 5, 7.0), ("3", 100, 1.0)]):
        rows.append({"src": "y2025", "train_number": tn, "start_date": "2025-01-01", "seq": 1, "station_code": "AAA", "t": t, "delay": dl, "hour": 0, "month": "2025-01", "day": "2025-01-01"})
        rows.append({"src": "y2025", "train_number": tn, "start_date": "2025-01-01", "seq": 2, "station_code": "BBB", "t": t + 30, "delay": dl + 2, "hour": 0, "month": "2025-01", "day": "2025-01-01"})
    d = c.add_density(pd.DataFrame(rows))
    a = d[d.station_code == "AAA"].sort_values("t").dens.tolist()
    assert a == [1, 1, 0]  # trains 1 and 2 are within 10 min of each other; train 3 is alone
    p = c.pairs(d)
    assert len(p) == 3 and (p.gain == 2.0).all() and (p.run_min == 30).all()
    g = np.array([0, 0, 1, 1])
    r = c._resid(np.array([1.0, 3.0, 10.0, 14.0]), [g])
    assert abs(r.sum()) < 1e-9 and r.tolist() == [-1.0, 1.0, -2.0, 2.0]
