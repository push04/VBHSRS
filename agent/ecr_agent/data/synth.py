"""Large seeded SYNTHETIC dataset for backtesting, model training and optimisation work.
Every table is provenance=simulated. The `truth_*` tables hold the hidden generator parameters so tests can check that a method
recovers what was planted. Models trained on this learn the generator, not the real railway: use it to validate pipelines and methods."""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .. import config

TYPES = {"ICF": 22, "LHB": 22, "MEMU": 12}
SPLIT_FRAC = (0.6, 0.8)   # time-based: first 60% train, next 20% validation, last 20% test


def _split(day_idx: np.ndarray, n_days: int) -> np.ndarray:
    f = day_idx / n_days
    return np.where(f < SPLIT_FRAC[0], "train", np.where(f < SPLIT_FRAC[1], "val", "test"))


def weather(n_days: int, start: date, rng: np.random.Generator) -> pd.DataFrame:
    d = pd.date_range(start, periods=n_days)
    doy = d.dayofyear.to_numpy()
    winter = np.exp(-0.5 * ((((doy - 15 + 183) % 366) - 183) / 28) ** 2)          # peak mid-January
    fog = np.clip(winter * rng.beta(2, 2, n_days) * 1.4, 0, 1)
    dew = np.clip(winter * rng.beta(2, 3, n_days), 0, 1)
    return pd.DataFrame({"date": d, "fog_index": fog.round(3), "dew_index": dew.round(3), "adhesion_index": (1 - 0.55 * np.maximum(fog, dew) - rng.normal(0, 0.03, n_days)).clip(0.2, 1).round(3)})


def generate(out: Path, rakes: int = 400, years: float = 3.0, seed: int = 42, start: date = date(2023, 1, 1), fmt: str = "parquet") -> dict:
    rng = np.random.default_rng(seed)
    out.mkdir(parents=True, exist_ok=True)
    n_days = int(365 * years)
    dep_ids = [d["id"] for d in config.load_yaml("depots.yaml")["depots"]][:3]
    w = weather(n_days, start, rng)
    day_idx = np.arange(n_days)
    split_day = _split(day_idx, n_days)

    # ---- rakes and hidden per-rake truth ----
    typ = rng.choice(list(TYPES), rakes, p=[0.45, 0.4, 0.15])
    R = pd.DataFrame({"rake_id": [f"SYN-{i:04d}" for i in range(rakes)], "type": typ, "coaches": [TYPES[t] for t in typ], "depot": rng.choice(dep_ids, rakes),
                      "age_years": rng.uniform(1, 28, rakes).round(1), "dv_age_years": rng.uniform(0, 9, rakes).round(1), "wsp_fitted": (typ == "LHB") | (rng.random(rakes) < 0.15),
                      "km_per_day": rng.uniform(250, 650, rakes).round(0)})
    truth_r = pd.DataFrame({"rake_id": R.rake_id, "bb_base_logit": -9.2 + 0.05 * R.age_years + 0.22 * R.dv_age_years + rng.normal(0, 0.3, rakes),
                            "wsp_fault": (R.wsp_fitted & (rng.random(rakes) < 0.12)), "wear_rate_mm_per_1000km": rng.lognormal(np.log(0.9), 0.25, rakes)})

    # ---- daily rake table: WSP activations, brake-binding failures (hazard from truth logit + adhesion + schedule overdue) ----
    adh = w.adhesion_index.to_numpy()
    lam_wsp = np.where(R.wsp_fitted.to_numpy()[:, None], 0.6 + 14 * (1 - adh)[None, :] ** 1.5 * np.where(truth_r.wsp_fault.to_numpy()[:, None], 2.2, 1.0), 0.0)
    wsp = rng.poisson(lam_wsp)
    last_sched = rng.integers(0, 30, rakes)
    since = (day_idx[None, :] + last_sched[:, None]) % 30                             # days since last 30-day schedule (cycle)
    logit = truth_r.bb_base_logit.to_numpy()[:, None] + 0.035 * since + 0.9 * (1 - adh)[None, :]
    p_bb = 1 / (1 + np.exp(-logit))
    bb = rng.random(p_bb.shape) < p_bb
    flat_p = 1 / (1 + np.exp(-(-9.0 + 2.2 * (1 - adh)[None, :] + 0.8 * truth_r.wsp_fault.to_numpy()[:, None] + 0.03 * since)))
    flat = rng.random(flat_p.shape) < flat_p
    ri, di = np.indices(wsp.shape)
    daily = pd.DataFrame({"rake_idx": ri.ravel().astype(np.int32), "day": di.ravel().astype(np.int32), "wsp_activations": wsp.ravel().astype(np.int16), "days_since_schedule": since.ravel().astype(np.int16),
                          "brake_binding": bb.ravel(), "wheel_flat": flat.ravel()})
    daily["rake_id"] = R.rake_id.to_numpy()[daily.rake_idx]
    daily["date"] = w.date.to_numpy()[daily.day]
    daily["split"] = split_day[daily.day]
    daily = daily.drop(columns=["rake_idx"])

    # ---- failures (en-route stops) from the daily events + a background of other-department causes ----
    tax = config.load_yaml("taxonomy.yaml")["causes"]
    ev = daily[daily.brake_binding | daily.wheel_flat][["rake_id", "date", "day", "split", "brake_binding"]].copy()
    ev["cause_code"] = np.where(ev.brake_binding, "BRAKE_BINDING", "WHEEL_FLAT")
    n_other = int(len(ev) * 0.8)
    others = [c for c, m in tax.items() if m["dept"] != "mechanical"]
    oth = pd.DataFrame({"rake_id": rng.choice(R.rake_id, n_other), "day": rng.integers(0, n_days, n_other), "cause_code": rng.choice(others, n_other)})
    oth["date"] = w.date.to_numpy()[oth.day]
    oth["split"] = split_day[oth.day]
    F = pd.concat([ev.drop(columns="brake_binding"), oth], ignore_index=True)
    mean = F.cause_code.map(lambda c: tax[c]["mean_stop_min"]).to_numpy(float)
    pri = config.load_yaml("duration_priors.yaml")["sigma_by_dept"]            # tail shape borrowed from real Dutch data; level stays the Indian placeholder
    sig = F.cause_code.map(lambda c: pri[tax[c]["dept"]]).to_numpy(float)
    F["stop_min"] = rng.lognormal(np.log(mean) - sig ** 2 / 2, sig).round(1).clip(1, 1440)      # keeps the configured mean, heavy tail
    F["downstream_delay_min"] = (F.stop_min * rng.gamma(2.0, 0.4, len(F))).round(1)
    F["dept"] = F.cause_code.map(lambda c: tax[c]["dept"])
    F["section_idx"] = rng.integers(0, 12, len(F)).astype(np.int8)

    # ---- wheel measurements at roughly monthly schedule visits for a wheelset sample ----
    wsets_per_rake = 8
    ws = R.loc[R.index.repeat(wsets_per_rake)].reset_index(drop=True)
    ws["wheelset_id"] = [f"{r}-W{i % wsets_per_rake}" for i, r in enumerate(ws.rake_id)]
    ws_rate = truth_r.wear_rate_mm_per_1000km.to_numpy()[ws.index // wsets_per_rake] * rng.lognormal(0, 0.15, len(ws))
    d0 = rng.uniform(900, 915, len(ws))
    visits = np.arange(15, n_days, 30)
    M = []
    for v in visits:
        km = ws.km_per_day.to_numpy() * (v + 1)
        dia = d0 - ws_rate * km / 1000 + rng.normal(0, 0.15, len(ws))
        flange = 28.5 - 0.35 * ws_rate * km / 1000 + rng.normal(0, 0.1, len(ws))
        M.append(pd.DataFrame({"wheelset_id": ws.wheelset_id.to_numpy(), "day": v, "km": km.astype(np.int64), "diameter_mm": dia.round(2), "flange_thickness_mm": flange.round(2)}))
    M = pd.concat(M, ignore_index=True)
    M["date"] = w.date.to_numpy()[M.day]
    M["split"] = _split(M.day.to_numpy(), n_days)
    truth_w = pd.DataFrame({"wheelset_id": ws.wheelset_id, "rate_mm_per_1000km": ws_rate, "d0_mm": d0, "km_per_day": ws.km_per_day})

    # ---- depot arrivals / exam durations for planner backtests ----
    n_arr = rakes * n_days // 12
    A = pd.DataFrame({"depot": rng.choice(dep_ids, n_arr), "day": rng.integers(0, n_days, n_arr), "minute_of_day": rng.integers(0, 1440, n_arr), "coaches": rng.choice([12, 16, 20, 22], n_arr),
                      "exam_min": rng.lognormal(np.log(360), 0.2, n_arr).round(0).astype(int), "slack_min": rng.integers(60, 420, n_arr)})
    A["date"] = w.date.to_numpy()[A.day]
    A["split"] = _split(A.day.to_numpy(), n_days)

    # ---- section-hour network table: loading, delay (own + secondary from failures + fog) ----
    hours = np.arange(n_days * 24)
    n_sec = 12
    hod = hours % 24
    base_load = 55 + 30 * np.sin((hod - 6) / 24 * 2 * np.pi)[None, :] + rng.normal(0, 8, (n_sec, len(hours))) + 4 * np.arange(n_sec)[:, None]
    fail_hr = np.zeros((n_sec, len(hours)))
    np.add.at(fail_hr, (F.section_idx.to_numpy().astype(int), np.minimum(F.day.to_numpy() * 24 + rng.integers(0, 24, len(F)), len(hours) - 1)), F.stop_min.to_numpy() + F.downstream_delay_min.to_numpy())
    fog_h = w.fog_index.to_numpy()[hours // 24]
    load = np.clip(base_load, 10, 180)
    delay = 0.05 * np.maximum(load - 80, 0) ** 1.4 + 0.5 * fail_hr + 6 * fog_h[None, :] + rng.gamma(2, 1.2, load.shape)
    si, hi = np.indices(load.shape)
    N = pd.DataFrame({"section_idx": si.ravel().astype(np.int8), "hour": hi.ravel().astype(np.int32), "loading_pct": load.ravel().round(1), "mean_delay_min": delay.ravel().round(2)})
    N["split"] = _split(N.hour.to_numpy() // 24, n_days)

    tables = {"rakes": R, "weather": w, "rake_daily": daily, "failures": F, "wheel_measurements": M, "depot_arrivals": A, "network_hourly": N, "truth_rakes": truth_r, "truth_wheelsets": truth_w}
    sizes = {}
    for name, df in tables.items():
        p = out / f"{name}.{fmt}"
        df.to_parquet(p, index=False) if fmt == "parquet" else df.to_csv(p, index=False)
        sizes[name] = {"rows": len(df), "mb": round(p.stat().st_size / 1e6, 2)}
    card = {"provenance": "simulated", "seed": seed, "rakes": rakes, "years": years, "start": start.isoformat(), "split": {"train": "first 60% of days", "val": "next 20%", "test": "last 20%"}, "tables": sizes,
            "warning": "Synthetic. Models trained here learn the generator. Use for pipeline validation and method recovery tests, never as evidence about real assets."}
    (out / "DATA_CARD.json").write_text(json.dumps(card, indent=1), encoding="utf-8")
    return card
