"""Tests for the OSM track estimator and the fog check, on hand-built geometry/data (fixtures, not real data)."""
import json
import math

import numpy as np
import pandas as pd

from ecr_agent.real import fogcheck, osm


def _ways(path, n_tracks, spacing_m=5.0):
    kx = 111.2 * math.cos(math.radians(25))
    els = []
    for t in range(n_tracks):
        off = t * spacing_m / 1000 / 111.2  # degrees lat offset
        g = [{"lon": 85.0 + i * 0.001, "lat": 25.0 + off} for i in range(101)]  # ~10 km, vertex every ~100 m
        els.append({"tags": {"railway": "rail", "electrified": "contact_line" if t == 0 else "no"}, "geometry": g})
    path.write_text(json.dumps({"elements": els}), encoding="utf-8")
    return kx


def test_osm_counts_parallel_tracks(tmp_path):
    for n in (1, 2, 3):
        p = tmp_path / f"w{n}.json"
        _ways(p, n)
        ways, pts, wi, nxt = osm.load(p)
        a = osm.section_attrs(ways, pts, wi, nxt, (85.0, 25.0), (85.1, 25.0))
        assert a["tracks"] == n and a["matched"] > 0.9


def test_osm_unmatched_when_no_track_nearby(tmp_path):
    p = tmp_path / "w.json"
    _ways(p, 1)
    ways, pts, wi, nxt = osm.load(p)
    a = osm.section_attrs(ways, pts, wi, nxt, (85.0, 26.0), (85.1, 26.0))
    assert a["matched"] == 0 and a["tracks"] is None


def test_fog_validate_detects_signal_and_skill(tmp_path):
    rng = np.random.default_rng(0)
    t = pd.date_range("2020-01-01", periods=6000, freq="h")
    risk = rng.random(len(t)) * 0.6
    fog = (risk + rng.normal(0, 0.15, len(t))) > 0.5
    era = pd.DataFrame({"time": t, "station": "PNBE", "fog_risk": risk, "relative_humidity_2m": 80, "temperature_2m": 15.0, "dew_point_2m": 10.0})
    utc = t - pd.Timedelta(hours=5, minutes=30) + pd.Timedelta(minutes=10)  # METAR at hh:10 IST-equivalent
    m = pd.DataFrame({"valid": utc, "station": "VEPT", "vis_m": np.where(fog, 400.0, 4000.0)})
    r = fogcheck.validate(m, era)
    assert r and r[0]["auc_fog_risk"] > 0.8 and r[0]["fog_hours"] == int(fog.sum())
    assert fogcheck.climatology(m)["VEPT"]["hours"] > 0


def test_fogmodel_feature_vector_matches_names():
    from ecr_agent.real import fogmodel
    assert len(fogmodel.features(90, 1, 3, 50, 10, 0, 6, 1)) == len(fogmodel.FEATURES)
