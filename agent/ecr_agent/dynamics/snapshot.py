"""Builds the `dynamics` block of the mech snapshot and the recommendations that come from it."""
from __future__ import annotations

import random
from datetime import datetime

from .. import config
from . import adhesion, braking, ride, weather

STATION_NAMES = {"DDU": "Pt. DD Upadhyaya (MGS coords)", "GAYA": "Gaya", "PNBE": "Patna", "GMO": "Gomoh", "DHN": "Dhanbad", "BJU": "Barauni"}


def build(rakes: list[dict], now: datetime, seed: int = 11) -> tuple[dict, list[dict]]:
    cfg = config.load_yaml("dynamics.yaml")
    ad, ws, br, rd = cfg["adhesion"], cfg["wsp"], cfg["braking"], cfg["ride"]
    stations = sorted({s for v in cfg["corridor_weather"].values() for s in v})
    obs, prov, desc = weather.observations(stations, now)

    st_rows = []
    for o in obs:
        cond = adhesion.classify(o, ad)
        st_rows.append({"station": o["station"], "name": STATION_NAMES.get(o["station"], o["station"]), "condition": cond,
                        "temp_c": round(o["temperature_2m"], 1), "rh_pct": int(o["relative_humidity_2m"]), "precip_mm_h": round(o.get("precipitation", 0.0), 1),
                        "fog_risk": round(o.get("fog_risk", 0.0), 2), "mu_ratio": ad["condition_factor"][cond]})
    cond_by = {r["station"]: r for r in st_rows}

    corr = []
    for cid, sts in cfg["corridor_weather"].items():
        have = [cond_by[s] for s in sts if s in cond_by]
        if not have:
            continue
        worst = min(have, key=lambda r: r["mu_ratio"])
        corr.append({"corridor": cid, "worst_station": worst["station"], "condition": worst["condition"], "mu_ratio": worst["mu_ratio"]})

    # braking: dry vs current worst corridor condition, per vehicle class, service and emergency
    worst_all = min(st_rows, key=lambda r: r["mu_ratio"]) if st_rows else {"condition": "dry", "mu_ratio": 1.0, "station": "n/a"}
    brk = []
    for veh in ("LHB", "ICF", "MEMU"):
        b, v = br[veh], br["speed_kmh"][veh]
        for mode, key in (("service", "service_decel_ms2"), ("emergency", "emergency_decel_ms2")):
            dry = braking.stopping_distance_m(v, b[key], b["buildup_s"], adhesion.mu_available(v, "dry", ad), br["gradient_permille"])
            cur = braking.stopping_distance_m(v, b[key], b["buildup_s"], adhesion.mu_available(v, worst_all["condition"], ad), br["gradient_permille"])
            mu_cur = adhesion.mu_available(v, worst_all["condition"], ad)
            brk.append({"vehicle": veh, "mode": mode, "speed_kmh": v, "dry_m": round(dry["distance_m"]), "now_m": round(cur["distance_m"]),
                        "increase_pct": round(100 * (cur["distance_m"] / dry["distance_m"] - 1), 1), "adhesion_limited": cur["adhesion_limited"],
                        "by_condition": {c: round(braking.stopping_distance_m(v, b[key], b["buildup_s"], adhesion.mu_available(v, c, ad), br["gradient_permille"])["distance_m"]) for c in ad["condition_factor"]},
                        "slide_prob": round(adhesion.slide_probability(b[key], mu_cur, ws), 3)})

    # ride: hunting margin vs wear, simulated wear per rake
    rng = random.Random(seed + 4)
    ride_rows = []
    for r in rakes:
        if r["type"] not in rd["max_speed_kmh"]:
            continue
        wear = round(rng.uniform(0, 7), 1)
        m = ride.hunting_margin(wear, r["type"], rd)
        ride_rows.append({"rake_id": r["rake_id"], "type": r["type"], "wear_mm": wear, **m})
    ride_rows.sort(key=lambda x: x["margin"])

    recs = []
    for c in corr:
        if c["mu_ratio"] <= 0.4:
            recs.append({"id": f"rec-adh-{c['corridor']}", "type": "adhesion_caution", "target": f"corridor-{c['corridor']}",
                         "action_text": f"Corridor {c['corridor']}: low adhesion at {c['worst_station']} ({c['condition'].replace('_', ' ')}). Review braking and WSP readiness for trains entering this corridor.",
                         "expected_benefit": {"delay_min_avoided": None, "detention_h_avoided": None}, "confidence": 0.35, "constraints_checked": ["dynamics.yaml (unverified)"],
                         "rationale": f"Weather {'replayed from real ERA5' if prov == 'replay' else 'simulated'}; adhesion factor {c['mu_ratio']}. Model unvalidated.", "status": "proposed"})
    for x in [x for x in ride_rows if x["margin"] < rd["margin_alert"]][:5]:
        recs.append({"id": f"rec-hunt-{x['rake_id']}", "type": "wheel_profile_check", "target": x["rake_id"],
                     "action_text": "Check wheel profile and yaw-damper condition at next pit.",
                     "expected_benefit": {"delay_min_avoided": None, "detention_h_avoided": None}, "confidence": 0.3, "constraints_checked": ["dynamics.yaml (unverified)"],
                     "rationale": f"Simulated wear {x['wear_mm']} mm gives hunting speed margin {x['margin']:+.0%} under the simplified model.", "status": "proposed"})

    block = {"model_status": "unvalidated", "parameters_verified": False,
             "weather": {"provenance": prov, "description": desc, "stations": st_rows},
             "corridors": corr, "braking": brk, "ride": ride_rows[:12],
             "notes": ["Braking distances use placeholder decelerations; read the dry-versus-now change, not the absolute metres.",
                       "Wheel wear for the ride table is simulated. No safety claim."]}
    return block, recs
