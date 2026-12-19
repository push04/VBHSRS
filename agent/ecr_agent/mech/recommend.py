"""Rule-based advisory recommendations. Each carries rationale, constraints checked and status 'proposed'."""
from __future__ import annotations


def recommend(rakes: list[dict]) -> list[dict]:
    out = []
    for r in rakes:
        ns = r["next_schedule"]
        if ns["overdue_days"] > ns.get("grace_days", 0):
            out.append({"id": f"rec-ovd-{r['rake_id']}", "type": "prioritise_pit", "target": r["rake_id"],
                        "action_text": f"Prioritise rake at {r['primary_depot']} pit: schedule {ns['type']} is {ns['overdue_days']} days overdue.",
                        "expected_benefit": {"delay_min_avoided": None, "detention_h_avoided": None},
                        "confidence": 0.6, "constraints_checked": ["periodicity.yaml (unverified)"],
                        "rationale": "Overdue beyond configured grace. Benefit not quantified until the depot planner exists (Phase 3).",
                        "status": "proposed"})
        if r["risk"]["brake_binding"] > 0.12:
            out.append({"id": f"rec-bb-{r['rake_id']}", "type": "extra_inspection", "target": r["rake_id"],
                        "action_text": "Extra brake-gear and DV check at next pit.",
                        "expected_benefit": {"delay_min_avoided": None, "detention_h_avoided": None},
                        "confidence": 0.4, "constraints_checked": [],
                        "rationale": f"Synthetic brake-binding risk {r['risk']['brake_binding']:.2f}; driver: {r['top_risk_driver']}.",
                        "status": "proposed"})
    out.sort(key=lambda x: -x["confidence"])
    return out[:40]
