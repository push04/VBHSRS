"""Monte Carlo rake-readiness: replay a plan with lognormal job-duration noise; delays propagate along each resource. Output is simulated."""
from __future__ import annotations

import numpy as np

from .model import Instance, Plan


def readiness(inst: Instance, plan: Plan, n: int = 300, cv: float = 0.2, seed: int = 5) -> list[dict]:
    rng = np.random.default_rng(seed)
    sig = np.sqrt(np.log(1 + cv ** 2))
    jobs = sorted(plan.jobs, key=lambda j: (j.start, j.kind))
    idx = {id(j): i for i, j in enumerate(jobs)}
    ready = {r.rake_id: np.zeros(n) for r in inst.rakes}
    end = np.zeros((len(jobs), n))
    exam_end = {}
    for j in jobs:
        dur = (j.end - j.start) * rng.lognormal(-sig ** 2 / 2, sig, n)
        start = np.full(n, float(j.start))
        for k in jobs:                                   # earlier jobs on the same resource that finished before this one started in the plan
            if k is not j and k.resource == j.resource and idx[id(k)] < idx[id(j)] and k.end <= j.start:
                start = np.maximum(start, j.start + (end[idx[id(k)]] - k.end))
        if j.kind == "wash":
            start = np.maximum(start, exam_end[j.rake_id])
        e = start + dur
        end[idx[id(j)]] = e
        if j.kind == "exam":
            exam_end[j.rake_id] = e
        else:
            ready[j.rake_id] = e
    out = []
    for r in inst.rakes:
        p50, p90 = np.percentile(ready[r.rake_id], [50, 90])
        out.append({"rake_id": r.rake_id, "departure_min": r.depart, "ready_p50_min": round(float(p50)), "ready_p90_min": round(float(p90)),
                    "at_risk": bool(p90 > r.depart), "provenance": "simulated"})
    return out
