"""Exact CP-SAT depot model (OR-Tools). Optional interval per (rake, feasible pit), cumulative per pit in coaches,
single wash line, exam -> wash precedence, outage windows as fixed full-capacity blocks. Minimises weighted lateness vs departure."""
from __future__ import annotations

from ortools.sat.python import cp_model

from . import baselines
from .model import Instance, Job, Plan


def solve(inst: Instance, time_limit_s: float = 10.0, hint: Plan | None = None, workers: int = 8) -> Plan:
    m = cp_model.CpModel()
    H = inst.horizon
    by_pit: dict[str, list] = {p.pit_id: [] for p in inst.pits}
    dem: dict[str, list[int]] = {p.pit_id: [] for p in inst.pits}
    ex_start, ex_end, wash_iv, pres = {}, {}, [], {}
    late_terms = []
    for r in inst.rakes:
        s = m.NewIntVar(r.arrive, H, f"s_{r.rake_id}")
        e = m.NewIntVar(r.arrive + r.exam_min, H + r.exam_min, f"e_{r.rake_id}")
        m.Add(e == s + r.exam_min)
        ex_start[r.rake_id], ex_end[r.rake_id] = s, e
        lits = []
        for p in inst.pits:
            if p.capacity < r.coaches:
                continue
            lit = m.NewBoolVar(f"x_{r.rake_id}_{p.pit_id}")
            by_pit[p.pit_id].append(m.NewOptionalIntervalVar(s, r.exam_min, e, lit, f"i_{r.rake_id}_{p.pit_id}"))
            dem[p.pit_id].append(r.coaches)
            pres[(r.rake_id, p.pit_id)] = lit
            lits.append(lit)
        if not lits:
            raise ValueError(f"rake {r.rake_id} fits no pit")
        m.AddExactlyOne(lits)
        ws = m.NewIntVar(r.arrive + r.exam_min, H + r.exam_min + inst.wash_min, f"ws_{r.rake_id}")
        we = m.NewIntVar(0, H + r.exam_min + 2 * inst.wash_min, f"we_{r.rake_id}")
        m.Add(ws >= e)
        wash_iv.append(m.NewIntervalVar(ws, inst.wash_min, we, f"w_{r.rake_id}"))
        m.Add(we == ws + inst.wash_min)
        late = m.NewIntVar(0, 2 * H, f"late_{r.rake_id}")
        m.Add(late >= we - r.depart)
        late_terms.append(r.weight * late)
        pres[(r.rake_id, "ws")] = ws
    for p in inst.pits:
        for i, (bs, be) in enumerate(p.blocked):
            by_pit[p.pit_id].append(m.NewIntervalVar(bs, be - bs, be, f"out_{p.pit_id}_{i}"))
            dem[p.pit_id].append(p.capacity)
        m.AddCumulative(by_pit[p.pit_id], dem[p.pit_id], p.capacity)
    m.AddNoOverlap(wash_iv)
    m.Minimize(1000 * sum(late_terms) + sum(ex_start.values()))   # lateness first, then earlier starts
    if hint:
        for j in hint.jobs:
            if j.kind == "exam":
                m.AddHint(ex_start[j.rake_id], j.start)
                for p in inst.pits:
                    if (j.rake_id, p.pit_id) in pres:
                        m.AddHint(pres[(j.rake_id, p.pit_id)], int(p.pit_id == j.resource))
            else:
                m.AddHint(pres[(j.rake_id, "ws")], j.start)
    sv = cp_model.CpSolver()
    sv.parameters.max_time_in_seconds = time_limit_s
    sv.parameters.num_workers = workers
    sv.parameters.random_seed = 1
    st = sv.Solve(m)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError(f"CP-SAT found no plan ({sv.StatusName(st)})")
    jobs = []
    for r in inst.rakes:
        pid = next(p.pit_id for p in inst.pits if (r.rake_id, p.pit_id) in pres and sv.Value(pres[(r.rake_id, p.pit_id)]))
        s0 = sv.Value(ex_start[r.rake_id])
        w0 = sv.Value(pres[(r.rake_id, "ws")])
        jobs += [Job(rake_id=r.rake_id, kind="exam", resource=pid, start=s0, end=s0 + r.exam_min), Job(rake_id=r.rake_id, kind="wash", resource="WASH", start=w0, end=w0 + inst.wash_min)]
    return Plan(jobs=jobs, solver="cp-sat" + (" (optimal)" if st == cp_model.OPTIMAL else " (feasible)"), objective=sv.ObjectiveValue())


def solve_warm(inst: Instance, time_limit_s: float = 10.0) -> Plan:
    """Warm-start from the better of FIFO and EDF so the result is never worse than either baseline."""
    from .validator import weighted_lateness
    a, b = baselines.fifo(inst), baselines.edf(inst)
    return solve(inst, time_limit_s, hint=a if weighted_lateness(inst, a) <= weighted_lateness(inst, b) else b)
