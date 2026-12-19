import math

import pytest

from ecr_agent import config
from ecr_agent.mech import wheels as w


def test_refuses_null_limits():
    lim = config.load_yaml("limits.yaml")
    with pytest.raises(w.LimitsUnavailable, match="null"):
        w.forecast_groups([{"group": "g", "current_mm": 850, "rate": w.Rate(.1, .2, .3)}], lim, "LHB")


def test_rul_never_negative_and_ordered():
    r = w.rul_km(800, 810, w.Rate(.1, .2, .3))
    assert r == {"rul_km_p10": 0.0, "rul_km_p50": 0.0, "rul_km_p90": 0.0}
    r = w.rul_km(850, 800, w.Rate(.1, .2, .4))
    assert 0 < r["rul_km_p10"] < r["rul_km_p50"] < r["rul_km_p90"]
    assert math.isinf(w.rul_km(850, 800, w.Rate(0, 0, 0))["rul_km_p50"])


def test_forecast_with_injected_limits():
    lim = {"LHB": {"condemning_diameter_mm": 845.0}}
    rows = w.forecast_groups([{"group": "DHN-LHB-A", "current_mm": 850, "rate": w.Rate(.2, .3, .4)}], lim, "LHB")
    assert rows[0]["action"] == "turn" and rows[0]["rul_km_p50"] == round(5 / .3 * 1000)


def test_conformal_coverage_near_nominal():
    # split-conformal: calibrate on one set of noise draws, check coverage on fresh draws
    import random
    rng = random.Random(1)
    cal = [rng.gauss(0, 1) for _ in range(500)]
    hw = w.conformal_halfwidth(cal, 0.2)
    test = [rng.gauss(0, 1) for _ in range(5000)]
    cov = sum(abs(x) <= hw for x in test) / len(test)
    assert 0.77 < cov < 0.83


def test_fit_rate_recovers_truth():
    rate = w.fit_rate(w.synthetic_truth(40, 5, 0.004))
    assert rate.p10 <= rate.p50 <= rate.p90 and rate.p50 == pytest.approx(4.0, rel=0.1)
