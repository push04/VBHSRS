"""Depot planning data model (pydantic) and a seeded instance generator. Times are minutes from the planning origin."""
from __future__ import annotations

import random

from pydantic import BaseModel, Field, model_validator

WASH_MIN = 45          # placeholder wash duration (VERIFY); one wash line


class Pit(BaseModel):
    pit_id: str
    capacity: int = Field(gt=0, description="length in coaches")
    blocked: list[tuple[int, int]] = Field(default_factory=list, description="outage windows [start,end)")


class Rake(BaseModel):
    rake_id: str
    coaches: int = Field(gt=0)
    arrive: int = Field(ge=0)
    depart: int
    exam_min: int = Field(gt=0)
    weight: int = Field(default=1, ge=1, description="priority; overdue schedules weigh more")

    @model_validator(mode="after")
    def _order(self):
        if self.depart <= self.arrive:
            raise ValueError("depart must be after arrive")
        return self


class Instance(BaseModel):
    depot_id: str
    pits: list[Pit]
    rakes: list[Rake]
    horizon: int = 4320
    wash_min: int = WASH_MIN


class Job(BaseModel):
    rake_id: str
    kind: str          # exam | wash
    resource: str      # pit id or "WASH"
    start: int
    end: int


class Plan(BaseModel):
    jobs: list[Job]
    solver: str
    objective: float | None = None


def make_instance(depot_id: str, pits: list[tuple[str, int]], n_rakes: int, seed: int, exam_h: float = 6.0, tight: float = 1.0) -> Instance:
    """Seeded instance: arrivals spread over 18 h, departures after exam+wash plus slack scaled by `tight` (smaller = tighter)."""
    rng = random.Random(seed)
    cap = max(c for _, c in pits)
    rakes = []
    for i in range(n_rakes):
        arrive = rng.randint(0, 18 * 60)
        exam = int(max(120, rng.gauss(exam_h * 60, 45)))
        slack = int(rng.uniform(60, 420) * tight)
        rakes.append(Rake(rake_id=f"R{i + 1:02d}", coaches=min(cap, rng.choice([12, 16, 20, 22])), arrive=arrive, depart=arrive + exam + WASH_MIN + slack,
                          exam_min=exam, weight=rng.choice([1, 1, 1, 2, 3])))
    return Instance(depot_id=depot_id, pits=[Pit(pit_id=p, capacity=c) for p, c in pits], rakes=rakes)
