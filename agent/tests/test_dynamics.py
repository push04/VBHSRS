from ecr_agent import config
from ecr_agent.dynamics import adhesion, braking, ride
from ecr_agent.providers.simulated import snapshots

CFG = config.load_yaml("dynamics.yaml")


def test_condition_classes():
    base = {"temperature_2m": 12, "relative_humidity_2m": 50, "dew_point_2m": 2, "precipitation": 0.0, "fog_risk": 0.0}
    a = CFG["adhesion"]
    assert adhesion.classify(base, a) == "dry"
    assert adhesion.classify({**base, "precipitation": 1.0}, a) == "wet"
    assert adhesion.classify({**base, "relative_humidity_2m": 98, "dew_point_2m": 11.5}, a) == "dew_or_fog"
    assert adhesion.classify({**base, "relative_humidity_2m": 88}, a) == "damp"


def test_adhesion_monotone_in_condition_and_speed():
    f = CFG["adhesion"]["condition_factor"]
    mu = [adhesion.mu_available(100, c, CFG["adhesion"]) for c in ("dry", "damp", "dew_or_fog", "leaf_or_oil")]
    assert mu == sorted(mu, reverse=True) and f["dry"] == 1.0
    assert adhesion.mu_available(40, "dry", CFG["adhesion"]) > adhesion.mu_available(130, "dry", CFG["adhesion"])


def test_stopping_distance_properties():
    d = lambda mu, v=110, g=0.0: braking.stopping_distance_m(v, 0.9, 6.0, mu, g)["distance_m"]
    assert d(0.03) > d(0.05) > d(0.08)           # lower adhesion, longer stop
    assert d(0.08, 130) > d(0.08, 100)            # faster, longer
    assert d(0.08, 110, 10) < d(0.08, 110, 0)      # uphill shortens
    assert braking.stopping_distance_m(110, 0.9, 6.0, 0.05)["adhesion_limited"]
    assert not braking.stopping_distance_m(110, 0.9, 6.0, 0.5)["adhesion_limited"]
    # hand check: v=100 km/h, a=1.0 m/s2, 0 s build-up -> v^2/2a = 385.8 m
    assert abs(braking.stopping_distance_m(100, 1.0, 0.0, 1.0)["distance_m"] - 385.8) < 0.5


def test_slide_probability_rises_with_demand_and_falls_with_mu():
    w = CFG["wsp"]
    assert adhesion.slide_probability(1.1, 0.05, w) > adhesion.slide_probability(0.6, 0.05, w)
    assert adhesion.slide_probability(1.0, 0.05, w) > adhesion.slide_probability(1.0, 0.15, w)


def test_hunting_margin_falls_with_wear():
    r = CFG["ride"]
    m = [ride.hunting_margin(w, "LHB", r)["margin"] for w in (0, 3, 7)]
    assert m == sorted(m, reverse=True)


def test_snapshot_block_labelled_and_unvalidated():
    s = snapshots(seed=3)["mech"]
    d = s["dynamics"]
    assert d["model_status"] == "unvalidated" and d["parameters_verified"] is False
    assert d["weather"]["provenance"] in ("replay", "simulated")
    assert all("by_condition" in b for b in d["braking"])
    assert all(r["expected_benefit"]["delay_min_avoided"] is None for r in s["mech_recommendations"] if r["type"] in ("adhesion_caution", "wheel_profile_check"))
