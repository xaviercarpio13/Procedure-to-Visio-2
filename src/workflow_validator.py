from __future__ import annotations

import re
from typing import Any


VALID_NODE_TYPES = {"start", "task", "exclusiveGateway", "end"}
VALID_FLOW_KINDS = {"main", "branch", "loopback"}


def safe_xml_id(value: str, fallback_prefix: str = "N") -> str:
    value = str(value or "").strip()
    value = re.sub(r"[^A-Za-z0-9_\-\.]", "_", value)

    if not value:
        value = fallback_prefix

    if not re.match(r"^[A-Za-z_]", value):
        value = f"{fallback_prefix}_{value}"

    return value


def normalize_workflow(workflow: dict[str, Any]) -> dict[str, Any]:
    """
    Validates and normalizes manually pasted workflow JSON.

    Guarantees:
    - title exists
    - lanes exist
    - node IDs are XML-safe
    - every node has number
    - START and END exist
    - flow source/target IDs are remapped if node IDs changed
    - every flow has kind: main | branch | loopback
    """

    if not isinstance(workflow, dict):
        raise ValueError("The pasted content must be a JSON object.")

    title = str(workflow.get("title") or "Proceso").strip()

    raw_nodes = workflow.get("nodes")
    raw_flows = workflow.get("flows")

    if not isinstance(raw_nodes, list) or not raw_nodes:
        raise ValueError("workflow.nodes must be a non-empty list.")

    if not isinstance(raw_flows, list):
        raise ValueError("workflow.flows must be a list.")

    # ----------------------------------------
    # Lanes
    # ----------------------------------------
    lanes = workflow.get("lanes")

    if not isinstance(lanes, list):
        lanes = []

    lanes = [str(lane).strip().rstrip(".") for lane in lanes if str(lane).strip()]

    for node in raw_nodes:
        lane = str(node.get("lane") or "").strip().rstrip(".")
        if lane and lane not in lanes:
            lanes.append(lane)

    if not lanes:
        lanes = ["Responsable"]

    default_lane = lanes[0]

    # ----------------------------------------
    # Nodes
    # ----------------------------------------
    id_map = {}
    nodes = []

    for index, node in enumerate(raw_nodes, start=1):
        old_id = str(node.get("id") or f"N{index}")
        node_id = safe_xml_id(old_id, fallback_prefix="N")

        # Avoid duplicate IDs
        base_id = node_id
        counter = 2
        while node_id in id_map.values():
            node_id = f"{base_id}_{counter}"
            counter += 1

        id_map[old_id] = node_id

        node_type = node.get("type", "task")

        if node_type not in VALID_NODE_TYPES:
            node_type = "task"

        lane = str(node.get("lane") or default_lane).strip().rstrip(".")
        if lane not in lanes:
            lanes.append(lane)

        name = str(node.get("name") or node_id).strip()

        number = str(node.get("number") or "").strip()
        if not number:
            if node_type == "start":
                number = "START"
            elif node_type == "end":
                number = "END"
            else:
                number = str(index)

        normalized_node = {
            "id": node_id,
            "type": node_type,
            "lane": lane,
            "name": name,
            "number": number,
        }

        if node.get("description"):
            normalized_node["description"] = str(node.get("description")).strip()

        nodes.append(normalized_node)

    # ----------------------------------------
    # Ensure START and END
    # ----------------------------------------
    node_ids = {node["id"] for node in nodes}

    if "START" not in node_ids:
        nodes.insert(0, {
            "id": "START",
            "type": "start",
            "lane": lanes[0],
            "name": "Inicio",
            "number": "START",
        })

    if "END" not in node_ids:
        nodes.append({
            "id": "END",
            "type": "end",
            "lane": lanes[-1],
            "name": "Fin",
            "number": "END",
        })

    node_ids = {node["id"] for node in nodes}

    # ----------------------------------------
    # Flows
    # ----------------------------------------
    flows = []

    for flow in raw_flows:
        source_raw = str(flow.get("source") or "").strip()
        target_raw = str(flow.get("target") or "").strip()

        source = id_map.get(source_raw, safe_xml_id(source_raw, fallback_prefix="N"))
        target = id_map.get(target_raw, safe_xml_id(target_raw, fallback_prefix="N"))

        if source not in node_ids:
            raise ValueError(f"Flow source does not exist: {source_raw}")

        if target not in node_ids:
            raise ValueError(f"Flow target does not exist: {target_raw}")

        kind = str(flow.get("kind") or "").strip()

        if kind not in VALID_FLOW_KINDS:
            # Reasonable default:
            # if it goes backward, it is probably loopback.
            source_idx = next((i for i, n in enumerate(nodes) if n["id"] == source), 0)
            target_idx = next((i for i, n in enumerate(nodes) if n["id"] == target), 0)
            kind = "loopback" if target_idx < source_idx else "main"

        normalized_flow = {
            "source": source,
            "target": target,
            "kind": kind,
        }

        if flow.get("name"):
            normalized_flow["name"] = str(flow.get("name")).strip()

        flows.append(normalized_flow)

    # ----------------------------------------
    # De-duplicate flows
    # ----------------------------------------
    seen = set()
    deduped_flows = []

    for flow in flows:
        key = (
            flow.get("source"),
            flow.get("target"),
            flow.get("name", ""),
            flow.get("kind", ""),
        )

        if key not in seen:
            deduped_flows.append(flow)
            seen.add(key)

    return {
        "title": title,
        "lanes": lanes,
        "nodes": nodes,
        "flows": deduped_flows,
    }