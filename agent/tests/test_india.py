"""Tests for the delay analysis on a tiny hand-built table (fixture, not data)."""
import pandas as pd

from ecr_agent.real import india


def _df():
    rows = []
    for day in range(1, 5):
        for k, (st, dl, sch) in enumerate([("A", 0, "08:00 AM"), ("B", 10, "09:00 AM"), ("C", 25, "10:00 AM")]):
            rows.append({"train": 1, "date": f"2024-09-{day:02d}", "station": st, "sch_arr": sch, "act_arr": sch, "arr_delay": float(dl), "sch_dep": sch, "dep_delay": float(dl), "zone": "ECR"})
    df = pd.DataFrame(rows)
    df["day"] = pd.to_datetime(df["date"])
    df["delay"] = df["arr_delay"]
    df["dep_min"] = india._minutes(df["sch_dep"])
    df["arr_min"] = india._minutes(df["sch_arr"])
    g = df.groupby(["train", "date"], sort=False)
    df["stop_idx"], df["next_station"], df["next_delay"] = g.cumcount(), g["station"].shift(-1), g["delay"].shift(-1)
    df["next_arr_min"], df["prev_delay"] = g["arr_min"].shift(-1), g["delay"].shift(1)
    df["run_min"] = (df.next_arr_min - df.dep_min) % 1440
    return df


def test_minutes_parse_and_wrap():
    assert india._minutes(pd.Series(["12:05 AM", "01:30 PM"])).tolist() == [5, 13 * 60 + 30]


def test_section_added_delay_and_per_day():
    df = _df()
    s = india.ecr_sections(df, {"A": "A", "B": "B", "C": "C"}, {"A": ("A", 25.0, 85.0), "B": ("B", 25.1, 85.1), "C": ("C", 25.2, 85.2)}, min_n=1)
    ab = next(x for x in s if (x["a"], x["b"]) == ("A", "B"))
    assert ab["mean_added"] == 10.0 and ab["n"] == 4 and ab["mean_run_min"] == 60.0
    bc = next(x for x in s if (x["a"], x["b"]) == ("B", "C"))
    assert bc["mean_added"] == 15.0 and bc["pct_lose_5"] == 100.0


def test_zone_table_stats():
    z = india.zone_table(_df())[0]
    assert z["zone"] == "ECR" and z["records"] == 12 and z["median"] == 10.0 and abs(z["mean"] - 35 / 3) < 0.1
