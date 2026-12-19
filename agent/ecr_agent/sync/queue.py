"""Small SQLite queue so snapshots survive the API or network being down."""
from __future__ import annotations

import sqlite3
from pathlib import Path


class Queue:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path))
        self.db.execute("create table if not exists q(id integer primary key, type text, key text unique, body blob)")
        self.db.commit()

    def put(self, stype: str, key: str, body: bytes) -> None:
        self.db.execute("insert or ignore into q(type,key,body) values(?,?,?)", (stype, key, body))
        self.db.commit()

    def pending(self, limit: int = 50) -> list[tuple[int, str, str, bytes]]:
        return self.db.execute("select id,type,key,body from q order by id limit ?", (limit,)).fetchall()

    def done(self, qid: int) -> None:
        self.db.execute("delete from q where id=?", (qid,))
        self.db.commit()

    def size(self) -> int:
        return self.db.execute("select count(*) from q").fetchone()[0]
