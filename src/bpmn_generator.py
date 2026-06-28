from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any


def _slug(text: str) -> str:
    import re
    text = text.lower()
    text = re.sub(r"[^a-z0-9áéíóúñü]+", "_", text)
    text = text.strip("_")
    return text or "process"


def generate_process_assets(workflow: dict[str, Any], output_dir: str | Path) -> dict[str, Path]:
    """
    New ELK-based generator.

    It does not use ProcessPiper. Python writes workflow.json, Node+ELK computes
    a stable A4 landscape layout, then Node writes BPMN DI + SVG preview.
    """
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    title_slug = _slug(workflow.get("title", "process"))
    workflow_json_path = output_dir / f"{title_slug}_workflow.json"
    bpmn_path = output_dir / f"{title_slug}.bpmn"
    svg_path = output_dir / f"{title_slug}.svg"

    workflow_json_path.write_text(
        json.dumps(workflow, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    project_root = Path(__file__).resolve().parents[1]
    node_script = project_root / "layout_engine" / "layout_workflow.js"

    result = subprocess.run(
        ["node", str(node_script), str(workflow_json_path), str(bpmn_path), str(svg_path)],
        cwd=str(project_root),
        capture_output=True,
        text=True,
        timeout=60,
    )

    if result.returncode != 0:
        raise RuntimeError(
            "ELK BPMN layout failed.\n\n"
            f"STDOUT:\n{result.stdout}\n\nSTDERR:\n{result.stderr}"
        )

    return {
        "png": svg_path,      # app.py can display SVG through st.image
        "svg": svg_path,
        "bpmn": bpmn_path,
        "raw_bpmn": bpmn_path,
    }
