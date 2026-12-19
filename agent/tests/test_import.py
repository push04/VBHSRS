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
