"""Build one depot's section of the `depot` snapshot: plan (Gantt jobs), rake readiness, KPIs, recommendations. All simulated."""
from __future__ import annotations

import random
from datetime import datetime

from . import baselines, planner_cpsat
from .model import WASH_MIN, Instance, Pit, Rake
from .readiness import readiness
from .validator import lateness, validate, weighted_lateness


def build(depot: dict, rakes: list[dict], now: datetime, seed: int, time_limit_s: float = 2.0) -> dict:
    pits = [Pit(pit_id=p["id"], capacity=p["icf"]) for p in depot["pits"] if p.get("icf")]
    base = {"plan_origin": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "plan": [], "rake_readiness": [], "recommendations": [], "unplanned": []}
    if not pits:
        return {**base, "kpis": {"planner": "no pit data in config"}}
    rng = random.Random(f"{seed}-{depot['id']}-{int(now.timestamp() // 3600)}")
    cap = max(p.capacity for p in pits)
    exam_h = depot.get("primary_maintenance_h") or 6
    rs, skipped = [], []
    for r in rakes:
        if r["coaches"] > cap:
            skipped.append({"rake_id": r["rake_id"], "reason": f"{r['coaches']} coaches exceed the longest pit ({cap})"})
            continue
        arrive = rng.randint(0, 12 * 60)
        exam = int(max(120, rng.gauss(exam_h * 60, 40)))
        rs.append(Rake(rake_id=r["rake_id"], coaches=r["coaches"], arrive=arrive, depart=arrive + exam + WASH_MIN + rng.randint(60, 300), exam_min=exam,
                       weight=2 if r["next_schedule"]["overdue_days"] > 0 else 1))
    base["unplanned"] = skipped
    if not rs:
        return {**base, "kpis": {"planner": "no rake fits a pit"}}
    inst = Instance(depot_id=depot["id"], pits=pits, rakes=rs)
    fifo, plan = baselines.fifo(inst), planner_cpsat.solve_warm(inst, time_limit_s)
    assert not validate(inst, plan), "planner produced an invalid plan"
    lf, lp = lateness(inst, fifo), lateness(inst, plan)
    ready = readiness(inst, plan)
    ex = {j.rake_id: j for j in plan.jobs if j.kind == "exam"}
    fx = {j.rake_id: j for j in fifo.jobs if j.kind == "exam"}
    recs = []
    for r in sorted(rs, key=lambda r: lf[r.rake_id] - lp[r.rake_id], reverse=True)[:3]:
        if lf[r.rake_id] - lp[r.rake_id] > 0:
            recs.append({"id": f"dep-{r.rake_id}", "type": "prioritise_pit", "target": r.rake_id, "confidence": 0.5, "status": "proposed",
                         "action_text": f"Place {r.rake_id} on {ex[r.rake_id].resource} at +{ex[r.rake_id].start} min (FIFO would start it at +{fx[r.rake_id].start}).",
                         "expected_benefit": {"delay_min_avoided": lf[r.rake_id] - lp[r.rake_id], "detention_h_avoided": None},
                         "rationale": f"Simulated: lateness {lf[r.rake_id]} → {lp[r.rake_id]} min versus FIFO. Durations are placeholders.", "constraints_checked": ["pit length", "arrival", "wash line", "precedence"]})
    busy = sum(j.end - j.start for j in plan.jobs if j.kind == "exam")
    span = max(j.end for j in plan.jobs)
    return {**base, "plan": [j.model_dump() for j in plan.jobs][:500], "rake_readiness": ready, "recommendations": recs,
            "kpis": {"planner": plan.solver, "weighted_lateness_fifo_min": weighted_lateness(inst, fifo), "weighted_lateness_planner_min": weighted_lateness(inst, plan),
                     "late_ready_departures_p90": sum(r["at_risk"] for r in ready), "rakes_planned": len(rs),
                     "pit_utilisation_pct": round(100 * busy / (span * len(pits)), 1), "validated": True}}
