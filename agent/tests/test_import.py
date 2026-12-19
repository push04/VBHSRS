"""Pipeline test with a tiny hand-written file. These rows are test fixtures, not data."""
import pandas as pd
import pytest

from ecr_agent.imports import failures

CSV = """event_time,train_no,section_or_station,cause_code,cause_text,stop_minutes,downstream_delay_minutes,coach_type,rake_id
2025-01-05 06:00,1,DHN-GMO,BRAKE_BINDING,,20,30,ICF,R1
2025-01-06 07:00,2,DHN-GMO,,Hot axle detected by HABD,50,60,LHB,R1
2025-01-06 07:00,2,DHN-GMO,,Hot axle detected by HABD,50,60,LHB,R1
2025-01-07 08:00,3,GAYA,,signal failure at home,30,,,R2
2025-01-08 09:00,4,GAYA,,something odd,10,,,R3
not a date,5,GAYA,FOG,,10,,,R4
2025-01-09 10:00,6,GAYA,FOG,,-5,,,R5
"""


def test_import_cleaning_mapping_and_summary(tmp_path):
    p = tmp_path / "f.csv"
    p.write_text(CSV)
    s = failures.run(p, "test-salt")
    c = s["cleaning"]
    assert (c["rows_read"], c["accepted"], c["rejected_bad_time"], c["rejected_bad_minutes"], c["rejected_duplicates"]) == (7, 4, 1, 1, 1)
    assert s["period"] == {"from": "2025-01-05", "to": "2025-01-08"}  # ISO read year-month-day
    causes = {x["cause"] for x in s["by_cause"]}
    assert {"BRAKE_BINDING", "HOT_AXLE", "SIGNAL_FAILURE", "UNMAPPED"} <= causes
    assert s["unmapped_events"] == 1
    depts = {x["dept"]: x["stop_min"] for x in s["by_dept"]}
    assert depts["mechanical"] == 70 and depts["snt"] == 30
    assert abs(sum(x["share"] for x in s["by_dept"]) - 1) < 0.01
    assert s["repeat_rakes_hashed"] and s["repeat_rakes_hashed"][0]["rake"].startswith("h_") and "R1" not in str(s)


def test_missing_columns_rejected():
    with pytest.raises(ValueError):
        failures.clean(pd.DataFrame({"foo": [1]}))


def test_day_first_dates_for_non_iso():
    df = pd.DataFrame({"event_time": ["05/01/2025 06:00", "31/12/2024 23:10"], "stop_minutes": ["10", "20"], "cause_code": ["FOG", "FOG"]})
    out, _ = failures.clean(df)
    assert sorted(out.event_time.dt.strftime("%Y-%m-%d")) == ["2024-12-31", "2025-01-05"]


def _depot_csv():
    rows = ["rake_id,depot,schedule_type,coaches,arrival_time,exam_start,exam_end,departure_time,scheduled_departure"]
    for d in range(4):
        for i in range(4):
            day = f"2025-02-{d + 1:02d}"
            a, s_, e = 2 + i, 3 + i, 8 + i
            rows.append(f"R{d}{i},DHN,A,16,{day} {a:02d}:00,{day} {s_:02d}:30,{day} {e:02d}:30,{day} {e + 2:02d}:30,{day} {e + 3:02d}:00")
    rows.append("BAD,DHN,A,16,2025-02-01 10:00,2025-02-01 09:00,2025-02-01 12:00,,")  # exam starts before arrival
    return "\n".join(rows)


def test_depot_import_summary_and_replay(tmp_path):
    from ecr_agent.imports import depots
    p = tmp_path / "d.csv"
    p.write_text(_depot_csv())
    s = depots.run(p, "salt")
    assert s["cleaning"]["accepted"] == 16 and s["cleaning"]["rejected_bad_order"] == 1
    row = s["by_schedule"][0]
    assert row["depot"] == "DHN" and row["exam_p50"] == 300.0 and row["wait_p50"] == 90.0
    r = s["replay"]
    assert r["status"] == "ok" and r["days"] == 4


def test_wheels_import_rate_and_refuses_null_limits(tmp_path):
    from ecr_agent.imports import wheels
    rows = ["wheelset_id,vehicle_class,measured_on,km,diameter_mm,flange_thickness_mm"]
    for w in range(5):
        for k in range(4):
            rows.append(f"W{w},ICF,2025-01-01,{k * 50000},{850 - 0.02 * k * 50 - w * 0.1},{28 - 0.01 * k * 50}")
    rows.append("W9,ICF,2025-01-01,0,5000,28")  # out of range
    p = tmp_path / "w.csv"
    p.write_text("\n".join(rows))
    s = wheels.run(p, "salt")
    assert s["cleaning"]["rejected_out_of_range_or_missing"] == 1 and s["wheelsets"] == 5
    d = next(f for f in s["fits"] if f["parameter"] == "diameter_mm")
    assert abs(d["rate_mm_per_1000km_p50"] - 0.02) < 0.002          # 0.02 mm per 1000 km by construction
    assert d["limit_available"] is False and "lowest_rul" not in d


def test_depot_replay_congested_day_planner_not_worse_than_fifo(tmp_path):
    from ecr_agent.imports import depots
    rows = ["rake_id,depot,schedule_type,coaches,arrival_time,exam_start,exam_end,departure_time,scheduled_departure"]
    # 8 rakes arrive together; actual process served them in the order below, one at a time (slow), against 4 pits
    for i in range(8):
        st = 2 + i * 1
        rows.append(f"R{i},DHN,A,16,2025-03-01 02:00,2025-03-01 {st:02d}:00,2025-03-01 {st + 4:02d}:00,,2025-03-01 {9 + (7 - i)}:00")
    p = tmp_path / "c.csv"
    p.write_text("\n".join(rows))
    # 8 rakes in one depot-day is >= 3, so it is replayed
    s = depots.run(p, "salt")["replay"]
    assert s["status"] == "ok" and s["mean_actual_min"] > 0
    assert s["mean_planner_min"] <= s["mean_fifo_min"] and s["mean_planner_min"] <= s["mean_actual_min"]
