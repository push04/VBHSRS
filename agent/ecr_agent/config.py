"""Load .env and YAML config. No third-party dotenv; plain parsing."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
CONFIG_DIR = ROOT / "config"
CONTRACTS_DIR = ROOT.parent / "contracts"


def load_env(path: Path | None = None) -> None:
    """Read KEY=VALUE lines into os.environ without overriding values already set."""
    p = path or ROOT / ".env"
    if not p.exists():
        return
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def load_yaml(name: str) -> dict:
    return yaml.safe_load((CONFIG_DIR / name).read_text(encoding="utf-8")) or {}


@dataclass(frozen=True)
class Settings:
    mode: str
    api_url: str
    secret: str
    agent_id: str
    cycle_seconds: int
    allow_real_data: bool
    salt: str

    @property
    def public_safe(self) -> bool:
        return not self.allow_real_data


def settings() -> Settings:
    load_env()
    e = os.environ.get
    return Settings(
        mode=e("ECR_MODE", "simulated"),
        api_url=e("ECR_API_URL", "http://localhost:3000/api/ecr").rstrip("/"),
        secret=e("ECR_INGEST_SECRET", ""),
        agent_id=e("ECR_AGENT_ID", "pc-01"),
        cycle_seconds=int(e("ECR_CYCLE_SECONDS", "30")),
        allow_real_data=e("ECR_ALLOW_REAL_DATA", "false").lower() == "true",
        salt=e("ECR_REDACTION_SALT", ""),
    )
