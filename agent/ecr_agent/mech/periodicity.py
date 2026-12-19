"""Schedule engine: next due date and overdue days from config, per coach type. Never hard-codes periods."""
from __future__ import annotations

from datetime import date, timedelta


def _add_months(d: date, months: int) -> date:
    y, m = divmod(d.month - 1 + months, 12)
    year, month = d.year + y, m + 1
    last = [31, 29 if year % 4 == 0 and (year % 100 or year % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
    return date(year, month, min(d.day, last))


def due_date(last_done: date, rule: dict) -> date:
    """rule is {days|months, grace_days}; due = last_done + period (grace is the permitted overrun)."""
    if "months" in rule:
        return _add_months(last_done, int(rule["months"]))
    return last_done + timedelta(days=int(rule["days"]))


def next_schedule(coach_type: str, last_done: dict[str, date], today: date, periodicity: dict) -> dict | None:
    """Earliest-due schedule for the type. Overdue days count only beyond the due date (grace shown separately)."""
    sched = (periodicity.get(coach_type) or {}).get("schedules") or {}
    best = None
    for name, rule in sched.items():
        if name not in last_done:
            continue
        due = due_date(last_done[name], rule)
        item = {"type": name, "due": due.isoformat(), "overdue_days": max(0, (today - due).days),
                "grace_days": int(rule.get("grace_days", 0))}
        if best is None or due < date.fromisoformat(best["due"]):
            best = item
    return best
