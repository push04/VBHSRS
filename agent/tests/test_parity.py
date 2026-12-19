import json
import math
from pathlib import Path

import pytest

from ecr_agent.physics import contact as c

G = json.loads((Path(__file__).parent / "golden_rail.json").read_text())
close = lambda a, b: a == pytest.approx(b, rel=1e-9, abs=1e-12)


def test_hertz():
    for v in G["hertz"]:
        assert close(c.hertz_g(v["rw"]), v["g"]) and close(c.hertz_force(v["delta"], v["rw"]), v["force"]) and close(c.hertz_stiffness(50000, v["rw"]), v["stiff"])


def test_ellipse():
    for v in G["ellipse"]:
        r2 = math.inf if v["R2"] == "inf" else v["R2"]
        r = c.hertz_ellipse(v["Q"], v["R1"], r2, v["R3"])
        assert all(close(r[k], v[k]) for k in ("a", "b", "p0", "Es"))


def test_kalker_polach_ck():
    for v in G["kalker"]:
        assert close(c.kalker_c11(v["ab"]), v["c"])
    for v in G["polach"]:
        assert close(c.polach(v["s"], v["V"], v["p"]), v["f"])
    for v in G["ck"]:
        assert close(c.curtius_kniffler(v["v"]), v["mu"])


def test_archard_klingel():
    for v in G["archard"]:
        assert close(c.archard_wear_rate(v["v"], v["Tg"], v["hardness"], v["railHard"], v["kwear"]), v["w"])
    for v in G["klingel"]:
        assert close(c.klingel_vc(v["conic"], v["yaw"], v["wheel"]), v["vc"])


def test_monotonicity():
    assert c.klingel_vc(0.2, 5, 920) < c.klingel_vc(0.1, 5, 920)  # hunting speed falls as conicity rises
    assert c.archard_wear_rate(20, 200, 300, 280, 1.5) > c.archard_wear_rate(20, 100, 300, 280, 1.5)
    assert c.hertz_ellipse(60000, .46, math.inf, .3)["p0"] > c.hertz_ellipse(40000, .46, math.inf, .3)["p0"]
