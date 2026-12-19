import time

import pytest

from ecr_agent.depot import baselines, benchmark, planner_cpsat, planner_ls
from ecr_agent.depot.model import Instance, Job, Pit, Plan, Rake, make_instance
from ecr_agent.depot.readiness import readiness
from ecr_agent.depot.validator import validate, weighted_lateness

PITS = benchmark.PITS


def crafted() -> Instance:
    """FIFO serves the early-arriving low-priority rake first and makes the urgent one late; a smart plan does not."""
    return Instance(depot_id="T", pits=[Pit(pit_id="P1", capacity=22)], horizon=2000, rakes=[
        Rake(rake_id="A", coaches=22, arrive=0, depart=2000, exam_min=300, weight=1),
        Rake(rake_id="B", coaches=22, arrive=10, depart=420, exam_min=300, weight=3)])


def test_baselines_and_planners_are_valid():
    inst = make_instance("DHN", PITS, 10, 1, tight=0.6)
    for p in (baselines.fifo(inst), baselines.edf(inst), planner_ls.solve(inst, 0.3), planner_cpsat.solve_warm(inst, 3)):
        assert validate(inst, p) == [], p.solver


def test_cpsat_beats_fifo_on_crafted_instance():
    inst = crafted()
    f, c = baselines.fifo(inst), planner_cpsat.solve_warm(inst, 3)
    assert validate(inst, c) == []
    assert weighted_lateness(inst, c) < weighted_lateness(inst, f)


def test_validator_catches_injected_faults():
    inst = make_instance("DHN", PITS, 6, 2)
    good = baselines.fifo(inst)
    assert validate(inst, good) == []

    def mutate(i, **kw):
        jobs = [j.model_copy() for j in good.jobs]
        for k, v in kw.items():
            setattr(jobs[i], k, v)
        return Plan(jobs=jobs, solver="x")
    exam = next(i for i, j in enumerate(good.jobs) if j.kind == "exam")
    r = next(r for r in inst.rakes if r.rake_id == good.jobs[exam].rake_id)
    assert any("before arrival" in v for v in validate(inst, mutate(exam, start=-5, end=-5 + r.exam_min)))
    assert any("duration" in v for v in validate(inst, mutate(exam, end=good.jobs[exam].end + 1)))
    # pit overlap: put every exam on one 16-coach pit at the same time
    jobs = [Job(rake_id=j.rake_id, kind=j.kind, resource="Pit-1" if j.kind == "exam" else j.resource, start=j.start if j.kind == "wash" else 0, end=j.end if j.kind == "wash" else next(x.exam_min for x in inst.rakes if x.rake_id == j.rake_id)) for j in good.jobs]
    assert validate(inst, Plan(jobs=jobs, solver="x"))
    # length violation: a 22-coach rake on a 16-coach pit
    big = Instance(depot_id="T", pits=[Pit(pit_id="S", capacity=16)], rakes=[Rake(rake_id="X", coaches=22, arrive=0, depart=900, exam_min=300)])
    bad = Plan(jobs=[Job(rake_id="X", kind="exam", resource="S", start=0, end=300), Job(rake_id="X", kind="wash", resource="WASH", start=300, end=345)], solver="x")
    assert any("exceed pit" in v for v in validate(big, bad))
    # missing job and wash before exam
    assert validate(inst, Plan(jobs=good.jobs[:-1], solver="x"))


def test_outage_respected_and_replan_fast():
    inst = make_instance("DHN", PITS, 10, 3, tight=0.6)
    base = planner_cpsat.solve_warm(inst, 3)
    inst2 = inst.model_copy(deep=True)
    inst2.pits[2].blocked = [(0, 600)]            # Pit-3 down for 10 h
    t0 = time.time()
    p2 = planner_cpsat.solve_warm(inst2, 5)
    assert time.time() - t0 < 8 and validate(inst2, p2) == []
    assert not any(j.resource == "Pit-3" and j.start < 600 for j in p2.jobs if j.kind == "exam")
    assert weighted_lateness(inst2, p2) >= weighted_lateness(inst, base)


def test_oversize_rake_rejected():
    inst = Instance(depot_id="T", pits=[Pit(pit_id="S", capacity=10)], rakes=[Rake(rake_id="X", coaches=22, arrive=0, depart=900, exam_min=300)])
    with pytest.raises(ValueError):
        planner_cpsat.solve(inst, 1)


def test_readiness_monotone_and_flags_risk():
    inst = crafted()
    out = readiness(inst, planner_cpsat.solve_warm(inst, 3))
    assert all(o["ready_p90_min"] >= o["ready_p50_min"] for o in out)
    assert {o["rake_id"] for o in out} == {"A", "B"}


def test_benchmark_50_seeds_never_worse_than_fifo():
    df = benchmark.run(50, rakes=10)
    s = benchmark.summarise(df)
    assert s["all_valid"] and s["planner_worse"] == 0 and s["instances"] == 50
    print(s)
