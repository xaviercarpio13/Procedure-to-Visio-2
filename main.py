from __future__ import annotations

import json
import sys
from pathlib import Path

from src.bpmn_generator import generate_process_assets
from src.vsdx_converter import convert_to_vsdx
from src.visio_postprocess import move_lane_labels_to_left
from src.workflow_validator import normalize_workflow


def run_pipeline(json_path: str | Path) -> dict:
    output_dir = Path("outputs")
    output_dir.mkdir(exist_ok=True)

    raw_workflow = json.loads(Path(json_path).read_text(encoding="utf-8"))
    workflow = normalize_workflow(raw_workflow)

    workflow_path = output_dir / "workflow.json"
    workflow_path.write_text(
        json.dumps(workflow, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    assets = generate_process_assets(workflow, output_dir)
    vsdx_path = convert_to_vsdx(assets["bpmn"], output_dir)
    fixed_vsdx_path = move_lane_labels_to_left(vsdx_path, workflow["lanes"])

    return {
        "workflow": workflow_path,
        "svg": assets["svg"],
        "bpmn": assets["bpmn"],
        "vsdx": fixed_vsdx_path,
    }


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit('Usage: python main.py "path/to/workflow.json"')

    result = run_pipeline(sys.argv[1])

    print("Generated files:")
    for key, path in result.items():
        print(f"{key}: {path}")