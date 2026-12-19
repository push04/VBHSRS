"""Simulated provider. Everything here is synthetic and labelled so. Deterministic for a given seed and clock."""
from __future__ import annotations

import math
import random
import uuid
from datetime import UTC, datetime

from .. import __version__, config
from ..mech.fleet import make_fleet
from ..mech.recommend import recommend

BANDS = [(80, "<80"), (100, "80-100"), (120, "100-120"), (150, "120-150")]


def band(u: float) -> str:
    for lim, name in BANDS:
        if u < lim:
            return name
    return ">150"


def _env(stype: str, now: datetime, agent_id: str, public_safe: bool, mix: dict) -> dict:
    return {"schema_version": "1.0.0", "snapshot_id": uuid.uuid4().hex, "snapshot_type": stype,
            "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "agent": {"id": agent_id, "version": __version__},
            "mode": "simulated", "provenance_mix": mix, "public_safe": public_safe}


def sections(cfg: dict) -> list[dict]:
    out = []
    for c in cfg["corridors"]:
        st = c["stations"]
        for i in range(len(st) - 1):
            out.append({"section_id": f"{c['id']}:{st[i]}-{st[i + 1]}", "corridor": c["id"], "from": st[i], "to": st[i + 1], "km": c["km"][i]})
    return out


def _failures(now: datetime, secs: list[dict], tax: dict, seed: int) -> list[dict]:
    """Hourly-bucketed failure draw over the last 24 h, rate by cause weight; stop time from taxonomy normal."""
    rng = random.Random(seed + int(now.timestamp() // 3600))
    causes = list(tax["causes"].items())
    weights = [3 if c[1]["dept"] == "mechanical" else 1 for c in causes]
    out = []
    for h in range(24):
        for _ in range(rng.choice([0, 1, 1, 2])):
            code, meta = rng.choices(causes, weights=weights)[0]
            stop = max(3.0, rng.gauss(meta["mean_stop_min"], meta["sd_min"]))
            sec = rng.choice(secs)
            ts = datetime.fromtimestamp(int(now.timestamp() // 3600) * 3600 - h * 3600 + rng.randint(0, 3599), UTC)
            # secondary delay: trains queued behind. Placeholder factor, not a model result.
            out.append({"ts": ts.strftime("%Y-%m-%dT%H:%M:%SZ"), "cause_code": code, "dept": meta["dept"], "section_id": sec["section_id"],
                        "stop_duration_min": round(stop, 1), "downstream_delay_min": round(stop * rng.uniform(0.3, 1.2), 1), "provenance": "simulated"})
    return sorted(out, key=lambda f: f["ts"], reverse=True)


def snapshots(now: datetime | None = None, seed: int = 11, public_safe: bool = True, agent_id: str = "pc-01") -> dict[str, dict]:
    now = now or datetime.now(UTC)
    secs_cfg = config.load_yaml("sections.yaml")
    tax, per, dep_cfg, limits = (config.load_yaml(f) for f in ("taxonomy.yaml", "periodicity.yaml", "depots.yaml", "limits.yaml"))
    secs = sections(secs_cfg)
    t = now.timestamp()
    rng = random.Random(seed)

    # --- network: trains travel back and forth along each corridor on a fixed pseudo-timetable ---
    trains, load = [], {s["section_id"]: 0 for s in secs}
    for c in secs_cfg["corridors"]:
        cs = [s for s in secs if s["corridor"] == c["id"]]
        total = sum(s["km"] for s in cs)
        for k in range(6):
            speed = rng.choice([45, 60, 75, 90]) / 3600  # km per second
            phase = rng.uniform(0, 2 * total)
            pos = (phase + t * speed) % (2 * total)
            km = pos if pos <= total else 2 * total - pos
            acc = 0.0
            for s in cs:
                if km <= acc + s["km"] or s is cs[-1]:
                    prog = min(1.0, max(0.0, (km - acc) / s["km"]))
                    load[s["section_id"]] += 1
                    delay = max(0, round(rng.gauss(8, 9) + 4 * math.sin(t / 900 + k), 1))
                    trains.append({"train_id": f"SIM{c['id']}{k + 1:02d}", "section_id": s["section_id"], "progress": round(prog, 3), "delay_min": delay,
                                   "p10": round(delay * 0.7, 1), "p50": delay, "p90": round(delay * 1.5 + 3, 1),
                                   "position_method": "simulated", "confidence": 0.5, "category": "freight" if k % 3 == 0 else "passenger"})
                    break
                acc += s["km"]
    sec_out = []
    for s in secs:
        n = load[s["section_id"]]
        u = round(min(180, 40 + 28 * n + 12 * math.sin(t / 1200 + len(s["from"]))), 1)
        sec_out.append({"section_id": s["section_id"], "from": s["from"], "to": s["to"], "corridor": s["corridor"], "utilisation_pct": u,
                        "band": band(u), "congestion_index": round(u / 100, 2), "headway_min": round(max(4, 30 - 3 * n), 1), "km": s["km"]})
    fails = _failures(now, secs, tax, seed)
    bn = sorted(sec_out, key=lambda x: -x["utilisation_pct"])[:3]
    net = _env("network", now, agent_id, public_safe, {"simulated": 1.0})
    net.update({"trains": trains, "sections": sec_out,
                "bottlenecks": [{"section_id": b["section_id"], "utilisation_pct": b["utilisation_pct"], "note": "highest simulated utilisation"} for b in bn],
                "recommendations": [], "kpis": {"trains_active": len(trains), "avg_delay_min": round(sum(x["delay_min"] for x in trains) / max(1, len(trains)), 1),
                                              "sections_over_100": sum(1 for s in sec_out if s["utilisation_pct"] >= 100)}})

    # --- mech ---
    rakes = make_fleet(dep_cfg["depots"], per, now.date(), seed)
    by_dept: dict[str, dict] = {}
    for f in fails:
        d = by_dept.setdefault(f["dept"], {"dept": f["dept"], "minutes": 0.0, "causes": {}})
        m = f["stop_duration_min"] + f["downstream_delay_min"]
        d["minutes"] += m
        d["causes"][f["cause_code"]] = d["causes"].get(f["cause_code"], 0) + m
    tot = sum(d["minutes"] for d in by_dept.values()) or 1
    dbd = [{"dept": d["dept"], "minutes": round(d["minutes"], 1), "share": round(d["minutes"] / tot, 3),
            "top_causes": [k for k, _ in sorted(d["causes"].items(), key=lambda kv: -kv[1])[:3]]} for d in sorted(by_dept.values(), key=lambda d: -d["minutes"])]
    have_limits = any(v.get("condemning_diameter_mm") is not None for v in limits.values())
    mech_s = _env("mech", now, agent_id, public_safe, {"simulated": 1.0})
    mech_s.update({
        "fleet": {"rakes": len(rakes), "coaches": sum(r["coaches"] for r in rakes), "wagons": 0, "locos": 0, "data_quality": ["synthetic"]},
        "rakes": rakes,
        "wheels": {"wheelsets": sum(r["coaches"] for r in rakes) * 4, "near_limit": None, "open_flats": None, "open_shelling": None, "model_status": "unvalidated",
                   "limits_available": have_limits, "note": "" if have_limits else "Wheel limits in limits.yaml are null (VERIFY), so no remaining-life forecast is computed.", "forecast": []},
        "failures_recent": fails[:120], "delay_by_department": dbd, "mech_recommendations": recommend(rakes),
        "kpis": {"rake_availability_pct": round(100 * sum(r["status"] in ("in_service", "awaiting_placement") for r in rakes) / len(rakes), 1),
                 "overdue_schedules_pct": round(100 * sum(r["next_schedule"]["overdue_days"] > 0 for r in rakes) / len(rakes), 1),
                 "en_route_failure_delay_min": round(sum(f["stop_duration_min"] for f in fails if f["dept"].startswith("mechanical")), 1),
                 "detector_coverage_pct": None}})

    # --- depot (Phase 1 stub: pit capacities from config, occupancy from rake status; planner arrives in Phase 3) ---
    deps = []
    for d in dep_cfg["depots"]:
        at = [r for r in rakes if r["primary_depot"] == d["id"] and r["status"] == "at_pit"]
        sick = [r for r in rakes if r["primary_depot"] == d["id"] and r["status"] == "sick_line"]
        pits = [{"pit_id": p["id"], "capacity_icf": p["icf"], "capacity_lhb": p["lhb"], "occupant": at[i]["rake_id"] if i < len(at) else None} for i, p in enumerate(d["pits"])]
        deps.append({"depot_id": d["id"], "name": d["name"], "verified": bool(d["verified"]), "pits": pits,
                     "sick_line": {"capacity": d["sick_line_capacity"], "occupants": len(sick), "detention_norm_h": dep_cfg["sick_line_detention_norm_h"]},
                     "queue": [{"rake_id": r["rake_id"], "waiting_for": "pit"} for r in at[len(pits):]], "rake_readiness": [], "plan": [], "recommendations": [],
                     "kpis": {"pit_utilisation_pct": round(100 * min(len(at), len(pits)) / len(pits), 1) if pits else None, "planner": "not built yet (Phase 3)"}})
    dep_s = _env("depot", now, agent_id, public_safe, {"simulated": 1.0})
    dep_s["depots"] = deps
    return {"network": net, "mech": mech_s, "depot": dep_s}
