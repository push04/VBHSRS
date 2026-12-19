"""Railway accidents in Bihar and Jharkhand from Wikipedia's list (CC BY-SA 4.0).

Wikipedia lists only notable accidents. This is NOT a complete safety record and gives no rate.
Coordinates come from the Wikipedia coordinates of the page the row links to, when it has one (approximate: a river or event page, not a surveyed point).
Each row keeps its cited cause text exactly as written there.
"""

from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://en.wikipedia.org/w/api.php"
PAGE = "List of railway accidents and incidents in India"
UA = {"User-Agent": "student-research-prototype/1.0 (open-data fetch)"}
STATES = ("Bihar", "Jharkhand")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def _get(params: dict) -> dict:
    url = API + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.load(r)


def fetch_wikitext(page: str = PAGE) -> str:
    j = _get({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "format": "json", "titles": page})
    return next(iter(j["query"]["pages"].values()))["revisions"][0]["slots"]["main"]["*"]


def plain(s: str) -> str:
    s = re.sub(r"<ref[^>]*?/>|<ref.*?</ref>", "", s, flags=re.DOTALL)
    s = re.sub(r"\{\{.*?\}\}", "", s, flags=re.DOTALL)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"'''?|<[^>]+>", "", s)
    return re.sub(r"\s+", " ", s.replace("*", " ")).strip(" |")


def links(s: str) -> list[str]:
    return [m.split("|")[0].split("#")[0] for m in re.findall(r"\[\[([^\]]+)\]\]", s)]


def parse(text: str) -> list[dict]:
    out = []
    for blk in re.split(r"\n\|-", text):
        cells = re.split(r"\n\|(?!\|)", "\n" + blk.strip("\n"))
        cells = [c for c in cells if c.strip()]
        if len(cells) < 4:
            continue
        date = plain(cells[0])
        m = re.search(r"(\d{1,2}) (" + "|".join(MONTHS) + r") (\d{4})", date)
        if not m:
            continue
        loc_raw = cells[2]
        loc = plain(loc_raw)
        state = next((s for s in STATES if s in loc), None)
        if not state:
            continue
        d = re.sub(r"[^\d]", "", plain(cells[3]).split("(")[0])
        out.append(
            {
                "date": f"{m.group(3)}-{MONTHS.index(m.group(2)) + 1:02d}-{int(m.group(1)):02d}",
                "year": int(m.group(3)),
                "trains": plain(cells[1])[:140],
                "place": loc,
                "state": state,
                "deaths": int(d) if d else None,
                "cause": plain(cells[4])[:300] if len(cells) > 4 else "",
                "_links": [t for t in links(loc_raw) if t not in (*STATES, "India")],
            }
        )
    return out


def parse_bullets(text: str) -> list[dict]:
    out, year = [], None
    for line in text.split("\n"):
        h = re.match(r"=+\s*(\d{4})\s*=+\s*$", line)
        if h:
            year = int(h.group(1))
            continue
        m = re.match(r"\*\s*(\d{1,2}) (" + "|".join(MONTHS) + r")\s*(?:&ndash;|–|-)\s*(.*)", line)
        if not (year and m):
            continue
        body = plain(m.group(3))
        state = next((s for s in STATES if s in body), None)
        if not state:
            continue
        k = re.search(r"(\d[\d,]*) (?:\w+ ){0,2}(?:were |was )?(?:killed|died|dead)", body)
        out.append(
            {
                "date": f"{year}-{MONTHS.index(m.group(2)) + 1:02d}-{int(m.group(1)):02d}",
                "year": year,
                "trains": "",
                "place": "",
                "state": state,
                "deaths": int(k.group(1).replace(",", "")) if k else None,
                "cause": body[:300],
                "_links": [t for t in links(m.group(3)) if t not in (*STATES, "India")],
            }
        )
    return out


def geocode(rows: list[dict]) -> None:
    titles = sorted({t for r in rows for t in r["_links"]})
    coords = {}
    for i in range(0, len(titles), 40):
        j = _get({"action": "query", "prop": "coordinates", "format": "json", "titles": "|".join(titles[i : i + 40]), "colimit": "max"})
        for p in j["query"]["pages"].values():
            if p.get("coordinates"):
                c = p["coordinates"][0]
                coords[p["title"]] = (round(c["lat"], 4), round(c["lon"], 4))
    for r in rows:
        r["lat"] = r["lon"] = None
        for t in r.pop("_links"):
            if t in coords:
                r["lat"], r["lon"] = coords[t]
                r["located_by"] = t
                break


def run(out: Path) -> dict:
    text = fetch_wikitext()
    rows = parse(text) + parse_bullets(text)
    geocode(rows)
    rows.sort(key=lambda r: r["date"])
    doc = {
        "schema": "ecr-accidents/1",
        "provenance": "observed",
        "source": "Wikipedia, List of railway accidents and incidents in India (https://en.wikipedia.org/wiki/List_of_railway_accidents_and_incidents_in_India)",
        "licence": "CC BY-SA 4.0",
        "scope": "Bihar and Jharkhand rows of a list of NOTABLE accidents. Incomplete: many accidents are missing, so this gives no rate and no trend. Cause text is as written on Wikipedia, not an official finding.",
        "n": len(rows),
        "accidents": rows,
    }
    out.write_text(json.dumps(doc, indent=1, ensure_ascii=False), encoding="utf-8")
    return doc
