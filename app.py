from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from datetime import datetime

import streamlit as st

from src.bpmn_generator import generate_process_assets
from src.vsdx_converter import convert_to_vsdx
from src.workflow_validator import normalize_workflow


st.set_page_config(page_title="Procedure to Visio", layout="wide")

st.title("Procedure JSON → BPMN → Visio")
st.caption("Paste a workflow JSON and generate BPMN, SVG preview, and VSDX.")

PROJECT_ROOT = Path(__file__).resolve().parent


EXAMPLE_JSON = {
    "title": "Plan Anual de Capacitación",
    "lanes": [
        "Analista de Talento Humano",
        "Responsables de las Unidades Administrativas",
        "Jefe Administrativo Financiero",
        "Jefe del Cuerpo de Bomberos"
    ],
    "nodes": [
        {
            "id": "START",
            "type": "start",
            "lane": "Analista de Talento Humano",
            "name": "Inicio",
            "number": "START"
        },
        {
            "id": "A1",
            "type": "task",
            "lane": "Analista de Talento Humano",
            "name": "Elaborar cronograma",
            "number": "1"
        },
        {
            "id": "G5",
            "type": "exclusiveGateway",
            "lane": "Analista de Talento Humano",
            "name": "¿Existen observaciones?",
            "number": "5"
        },
        {
            "id": "A5_1",
            "type": "task",
            "lane": "Analista de Talento Humano",
            "name": "Realizar correcciones",
            "number": "5.1"
        },
        {
            "id": "A7",
            "type": "task",
            "lane": "Jefe del Cuerpo de Bomberos",
            "name": "Aprobar plan",
            "number": "7"
        },
        {
            "id": "END",
            "type": "end",
            "lane": "Jefe del Cuerpo de Bomberos",
            "name": "Fin",
            "number": "END"
        }
    ],
    "flows": [
        {
            "source": "START",
            "target": "A1",
            "kind": "main"
        },
        {
            "source": "A1",
            "target": "G5",
            "kind": "main"
        },
        {
            "source": "G5",
            "target": "A5_1",
            "name": "Sí",
            "kind": "branch"
        },
        {
            "source": "G5",
            "target": "A7",
            "name": "No",
            "kind": "main"
        },
        {
            "source": "A5_1",
            "target": "G5",
            "kind": "loopback"
        },
        {
            "source": "A7",
            "target": "END",
            "kind": "main"
        }
    ]
}


with st.expander("Expected JSON format", expanded=False):
    st.code(json.dumps(EXAMPLE_JSON, ensure_ascii=False, indent=2), language="json")

json_text = st.text_area(
    "Paste workflow JSON",
    value=json.dumps(EXAMPLE_JSON, ensure_ascii=False, indent=2),
    height=520,
)

generate = st.button("Generate Visio file", type="primary")

if generate:
    run_id = datetime.now().strftime("%Y%m%d_%H%M%S")
    output_dir = Path("outputs") / run_id
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        with st.spinner("Reading and validating JSON..."):
            raw_workflow = json.loads(json_text)
            workflow = normalize_workflow(raw_workflow)

            workflow_path = output_dir / "workflow.json"
            workflow_path.write_text(
                json.dumps(workflow, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )

        with st.spinner("Generating BPMN and SVG preview..."):
            assets = generate_process_assets(workflow, output_dir)

        with st.spinner("Converting BPMN to VSDX..."):
            vsdx_path = convert_to_vsdx(assets["bpmn"], output_dir)

            try:
                postprocess_script = PROJECT_ROOT / "postprocess_vsdx.py"

                result = subprocess.run(
                    [
                        sys.executable,
                        str(postprocess_script),
                        str(Path(vsdx_path).resolve()),
                        json.dumps(workflow["lanes"], ensure_ascii=False),
                    ],
                    capture_output=True,
                    text=True,
                    timeout=45,
                )

                fixed_vsdx_path = vsdx_path

                for line in result.stdout.splitlines():
                    if line.startswith("FIXED_FILE="):
                        fixed_vsdx_path = Path(line.replace("FIXED_FILE=", "").strip())
                        break

                if result.returncode == 0 and fixed_vsdx_path.exists():
                    vsdx_path = fixed_vsdx_path
                elif result.returncode != 0:
                    st.warning("VSDX created, but lane-label cleanup failed.")
                    with st.expander("Technical details"):
                        st.code(result.stderr or result.stdout)

            except subprocess.TimeoutExpired:
                st.warning("VSDX created, but lane-label cleanup took too long. Skipping cleanup.")
            except Exception as exc:
                st.warning(f"VSDX created, but lane-label cleanup failed: {exc}")

        st.success("Done!")

        col1, col2 = st.columns([2, 1])

        with col1:
            st.image(str(assets["svg"]), caption="Generated preview", width="stretch")

        with col2:
            st.download_button(
                "Download VSDX",
                data=vsdx_path.read_bytes(),
                file_name=vsdx_path.name,
                mime="application/vnd.ms-visio.drawing",
            )

            st.download_button(
                "Download BPMN",
                data=assets["bpmn"].read_bytes(),
                file_name=assets["bpmn"].name,
                mime="application/xml",
            )

            st.download_button(
                "Download SVG",
                data=assets["svg"].read_bytes(),
                file_name=assets["svg"].name,
                mime="image/svg+xml",
            )

            st.download_button(
                "Download JSON",
                data=workflow_path.read_bytes(),
                file_name=workflow_path.name,
                mime="application/json",
            )

        with st.expander("Normalized workflow JSON"):
            st.json(workflow)

    except json.JSONDecodeError as exc:
        st.error("Invalid JSON. Please check commas, quotes, brackets, and braces.")
        st.exception(exc)

    except Exception as exc:
        st.error(str(exc))
        st.exception(exc)