"""Local-search fallback for large depots: hill climbing over the rake order with the greedy decoder (pairwise swaps / moves)."""
from __future__ import annotations

import random
import time

from . import baselines
from .model import Instance, Plan
from .validator import weighted_lateness


def solve(inst: Instance, time_limit_s: float = 2.0, seed: int = 1, start: Plan | None = None) -> Plan:
    rng = random.Random(seed)
    order = sorted(inst.rakes, key=lambda r: r.depart)
    best_plan = baselines.decode(inst, order, "local-search")
    best = weighted_lateness(inst, best_plan)
    t0 = time.time()
    while time.time() - t0 < time_limit_s and len(order) > 1:
        cand = order[:]
        i, j = rng.sample(range(len(cand)), 2)
        if rng.random() < 0.5:
            cand[i], cand[j] = cand[j], cand[i]
        else:
            cand.insert(j, cand.pop(i))
        pl = baselines.decode(inst, cand, "local-search")
        c = weighted_lateness(inst, pl)
        if c <= best:
            order, best, best_plan = cand, c, pl
    best_plan.objective = float(best)
    return best_plan
