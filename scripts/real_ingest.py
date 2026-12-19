import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent"))
from ecr_agent.data import real
r = Path(__file__).resolve().parents[1] / "agent" / "data" / "real"
print(json.dumps(real.ingest_services(r, r / "processed"), indent=1), flush=True)
