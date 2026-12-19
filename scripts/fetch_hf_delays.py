"""Download community delay datasets from Hugging Face into agent/data/real/ (git-ignored, never published raw).

pjay-in/indian-railways-delays: CC BY 4.0 as declared by the uploader. Its 2026-10-10_ config was collected from NTES by the uploader
and its 2025-02-08_2026-02-07 config is converted from a Kaggle set (rxydenxd, MIT) of unstated origin. Upstream rights to the
underlying NTES data are not established; the project owner accepted that risk, so raw files stay local and only aggregates are shown.
therajasekhar/india-public-railway-stations: licence "other" (GatiShakti + Indian Railways stations with zone and division).
"""
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

root = Path(__file__).resolve().parents[1] / "agent" / "data" / "real"
jobs = {
    "hf_delays": ("pjay-in/indian-railways-delays", ["*.parquet", "README.md"]),
    "hf_stations": ("therajasekhar/india-public-railway-stations", ["data/*.parquet", "README.md", "sources.json"]),
}
for name, (repo, pats) in jobs.items():
    print("downloading", repo, flush=True)
    p = snapshot_download(repo_id=repo, repo_type="dataset", allow_patterns=pats, local_dir=str(root / name))
    print("  ->", p, flush=True)
sys.exit(0)
