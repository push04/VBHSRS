"""Greedy decoder (also used by local search) and the FIFO / earliest-departure-first baselines."""
from __future__ import annotations

from .model import Instance, Job, Plan, Rake


class Timeline:
    """Cumulative-capacity timeline of one pit (coaches). Outage windows are fixed full-capacity blocks."""

    def __init__(self, cap: int, blocked: list[tuple[int, int]]):
        self.cap = cap
        self.busy: list[tuple[int, int, int]] = [(s, e, cap) for s, e in blocked]

    def fits(self, s: int, e: int, d: int) -> bool:
        pts = [s] + [b[0] for b in self.busy if s < b[0] < e]
        return all(sum(x for bs, be, x in self.busy if bs <= t < be) + d <= self.cap for t in pts)

    def earliest(self, t: int, dur: int, d: int) -> int:
        cands = sorted({t} | {b[1] for b in self.busy if b[1] > t})
        for c in cands:
            if self.fits(c, c + dur, d):
                return c
        raise RuntimeError("no slot")  # unreachable: last candidate is after all jobs

    def add(self, s: int, e: int, d: int) -> None:
        self.busy.append((s, e, d))


def decode(inst: Instance, order: list[Rake], solver: str) -> Plan:
    """Place rakes in the given order: earliest exam start over feasible pits, then earliest free wash slot."""
    tl = {p.pit_id: Timeline(p.capacity, p.blocked) for p in inst.pits}
    wash = Timeline(1, [])
    jobs: list[Job] = []
    for r in order:
        best = None
        for p in inst.pits:
            if p.capacity < r.coaches:
                continue
            s = tl[p.pit_id].earliest(r.arrive, r.exam_min, r.coaches)
            if best is None or s < best[0]:
                best = (s, p.pit_id)
        if best is None:
            raise ValueError(f"rake {r.rake_id} fits no pit")
        s, pid = best
        tl[pid].add(s, s + r.exam_min, r.coaches)
        ws = wash.earliest(s + r.exam_min, inst.wash_min, 1)
        wash.add(ws, ws + inst.wash_min, 1)
        jobs += [Job(rake_id=r.rake_id, kind="exam", resource=pid, start=s, end=s + r.exam_min),
                 Job(rake_id=r.rake_id, kind="wash", resource="WASH", start=ws, end=ws + inst.wash_min)]
    return Plan(jobs=jobs, solver=solver)


def fifo(inst: Instance) -> Plan:
    return decode(inst, sorted(inst.rakes, key=lambda r: (r.arrive, r.rake_id)), "fifo")


def edf(inst: Instance) -> Plan:
    return decode(inst, sorted(inst.rakes, key=lambda r: (r.depart, r.rake_id)), "earliest-departure-first")
