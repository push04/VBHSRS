"""Independent plan checker. Does not share code with the planners (only the data model)."""
from __future__ import annotations

import itertools

from .model import Instance, Plan


def lateness(inst: Instance, plan: Plan) -> dict[str, int]:
    wash_end = {j.rake_id: j.end for j in plan.jobs if j.kind == "wash"}
    return {r.rake_id: max(0, wash_end.get(r.rake_id, 10 ** 9) - r.depart) for r in inst.rakes}


def weighted_lateness(inst: Instance, plan: Plan) -> int:
    late = lateness(inst, plan)
    return sum(r.weight * late[r.rake_id] for r in inst.rakes)


def validate(inst: Instance, plan: Plan) -> list[str]:
    """Return a list of hard-constraint violations (empty = valid). Lateness is a cost, not a violation."""
    v: list[str] = []
    rk = {r.rake_id: r for r in inst.rakes}
    pits = {p.pit_id: p for p in inst.pits}
    for r in inst.rakes:
        kinds = [j.kind for j in plan.jobs if j.rake_id == r.rake_id]
        if sorted(kinds) != ["exam", "wash"]:
            v.append(f"{r.rake_id}: needs exactly one exam and one wash, got {kinds}")
    ex = {j.rake_id: j for j in plan.jobs if j.kind == "exam"}
    for j in plan.jobs:
        r = rk.get(j.rake_id)
        if r is None:
            v.append(f"unknown rake {j.rake_id}")
            continue
        want = r.exam_min if j.kind == "exam" else inst.wash_min
        if j.end - j.start != want:
            v.append(f"{j.rake_id} {j.kind}: duration {j.end - j.start} != {want}")
        if j.kind == "exam":
            if j.start < r.arrive:
                v.append(f"{j.rake_id}: exam starts before arrival")
            p = pits.get(j.resource)
            if p is None:
                v.append(f"{j.rake_id}: unknown pit {j.resource}")
            elif p.capacity < r.coaches:
                v.append(f"{j.rake_id}: {r.coaches} coaches exceed pit {p.pit_id} length {p.capacity}")
            elif any(j.start < be and bs < j.end for bs, be in p.blocked):
                v.append(f"{j.rake_id}: exam overlaps outage on {p.pit_id}")
        elif j.resource != "WASH":
            v.append(f"{j.rake_id}: wash on {j.resource}")
        elif j.rake_id in ex and j.start < ex[j.rake_id].end:
            v.append(f"{j.rake_id}: wash starts before exam ends")
    for pid, p in pits.items():                     # capacity sweep over start events
        js = [j for j in plan.jobs if j.kind == "exam" and j.resource == pid and j.rake_id in rk]
        for t in {j.start for j in js}:
            used = sum(rk[j.rake_id].coaches for j in js if j.start <= t < j.end)
            if used > p.capacity:
                v.append(f"{pid}: {used} coaches at t={t} exceeds length {p.capacity}")
    ws = sorted((j.start, j.end, j.rake_id) for j in plan.jobs if j.kind == "wash")
    for a, b in itertools.pairwise(ws):
        if b[0] < a[1]:
            v.append(f"wash overlap {a[2]} / {b[2]}")
    return v
