"""Seeded synthetic fleet for the pilot depots. Not real assets; IDs are fake and still get hashed in public mode."""
from __future__ import annotations

import math
import random
from datetime import date, timedelta

from .periodicity import next_schedule

TYPES = [("ICF", 22, 0.5), ("LHB", 22, 0.4), ("MEMU", 12, 0.1)]
STATUSES = ["in_service", "in_service", "in_service", "in_service", "at_pit", "sick_line", "awaiting_placement"]
DRIVERS = {"brake_binding": "DV age and previous binding cases", "wheel_flat": "low-adhesion exposure",
           "wsp_fault": "WSP fault history", "hot_axle": "bearing age", "suspension": "spring age"}


def _sigmoid(x: float) -> float:
    return 1 / (1 + math.exp(-x))


def make_fleet(depots: list[dict], periodicity: dict, today: date, seed: int = 7, per_depot: int = 8) -> list[dict]:
    rng = random.Random(seed)
    rakes: list[dict] = []
    for d in depots:
        for i in range(per_depot):
            t, n, _ = rng.choices(TYPES, weights=[w for *_, w in TYPES])[0]
            # last-done dates spread over one period plus a small overrun tail, so roughly 8-10% end up overdue
            sched = periodicity.get(t, {}).get("schedules") or {}
            last = {name: today - timedelta(days=int(rng.uniform(0, 1.1) * (rule.get("days") or rule["months"] * 30)))
                    for name, rule in sched.items()}
            ns = next_schedule(t, last, today, periodicity)
            age = rng.uniform(1, 28)
            prev_bb = rng.choice([0, 0, 0, 1, 2])
            overdue = (ns or {}).get("overdue_days", 0)
            risk = {
                "brake_binding": _sigmoid(-4.0 + 0.07 * age + 0.6 * prev_bb + 0.02 * min(overdue, 30)),
                "wheel_flat": _sigmoid(-3.6 + 0.04 * age + 0.01 * min(overdue, 30) + rng.gauss(0, 0.3)),
                "wsp_fault": _sigmoid(-3.4 + 0.05 * age + rng.gauss(0, 0.4)) if t == "LHB" else 0.0,
                "hot_axle": _sigmoid(-4.0 + 0.08 * age + rng.gauss(0, 0.3)),
                "suspension": _sigmoid(-3.5 + 0.06 * age + rng.gauss(0, 0.3)),
            }
            top = max(risk, key=risk.get)
            rakes.append({
                "rake_id": f"SIM-{d['id']}-{i + 1:02d}", "type": t, "coaches": n, "primary_depot": d["id"],
                "link_id": f"LNK-{d['id']}-{rng.randint(1, 12):02d}", "status": rng.choice(STATUSES),
                "next_schedule": ns or {"type": "none", "due": today.isoformat(), "overdue_days": 0},
                "risk": {k: round(v, 3) for k, v in risk.items()},
                "top_risk_driver": DRIVERS[top], "_age": round(age, 1)})
    for r in rakes:
        r.pop("_age")
    return rakes
