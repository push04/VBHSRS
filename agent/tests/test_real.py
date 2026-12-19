import pandas as pd

from ecr_agent.data import real


def test_disruption_shapes_lognormal_fit(tmp_path):
    d = tmp_path / "rdt_disruptions"
    d.mkdir()
    import numpy as np
    x = np.random.default_rng(1).lognormal(3.0, 0.8, 400).round(0).clip(1)
    pd.DataFrame({"rdt_id": range(400), "cause_group": "rolling stock", "statistical_cause_en": "broken down train", "duration_minutes": x, "start_time": "2023-01-01 00:00:00"}).to_csv(d / "disruptions-2023.csv", index=False)
    s = real.disruption_shapes(tmp_path)
    assert abs(s.ln_mu.iloc[0] - 3.0) < 0.15 and abs(s.ln_sigma.iloc[0] - 0.8) < 0.1


def test_fra_filter_keeps_only_mechanical(tmp_path):
    f = tmp_path / "f.csv"
    pd.DataFrame({"year": [2015, 2015, 2005], "primaryaccidentcausecode": ["E53C", "T101", "E53C"], "primaryaccidentcause": ["Broken rim", "Track", "Broken rim"], "trainspeed": [20, 30, 10], "totaldamagecost": [1000, 5, 7]}).to_csv(f, index=False)
    g = real.fra_mechanical_causes(f)
    assert len(g) == 1 and g.n.iloc[0] == 1 and bool(g.wheel_brake_bearing.iloc[0])
