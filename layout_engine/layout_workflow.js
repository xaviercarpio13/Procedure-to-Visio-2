const fs = require("fs");

// =====================================================
// PAGE SETTINGS
// =====================================================
const A4_W = 1122;
const A4_H = 794;
const MARGIN = 35;
const LANE_LABEL_W = 90;

const MIN_READABLE_SCALE = 0.85;
const EXTRA_CANVAS_PAD = 80;

// =====================================================
// LAYOUT SETTINGS
// =====================================================
const COL_GAP = 95;
const ROW_GAP = 40;

const TASK_MIN_W = 155;
const TASK_MAX_W = 245;
const TASK_MIN_H = 62;
const TASK_MAX_H = 92;

const GATEWAY_SIZE = 64;
const EVENT_SIZE = 38;

// =====================================================
// HELPERS
// =====================================================
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeId(s, prefix = "ID") {
  let out = String(s ?? "").replace(/[^A-Za-z0-9_\-\.]/g, "_");
  if (!/^[A-Za-z_]/.test(out)) out = `${prefix}_${out}`;
  return out;
}

function flowId(i) {
  return `Flow_${i + 1}`;
}

function nodeTag(type) {
  if (type === "start") return "bpmn:startEvent";
  if (type === "end") return "bpmn:endEvent";
  if (type === "exclusiveGateway") return "bpmn:exclusiveGateway";
  return "bpmn:task";
}

function parseNumber(n) {
  if (!n || n === "START") return -1;
  if (n === "END") return 999999;

  const parts = String(n)
    .split(".")
    .map((p) => parseInt(p, 10))
    .filter((p) => !Number.isNaN(p));

  if (!parts.length) return 0;

  return parts[0] + (parts[1] || 0) / 10 + (parts[2] || 0) / 100;
}

function wrapText(text, maxChars = 22) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;

    if (test.length <= maxChars) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }

  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function displayName(node) {
  if (node.type === "start" || node.type === "end") return node.name || "";

  const number = node.number && !["START", "END"].includes(node.number)
    ? `${node.number}. `
    : "";

  return `${number}${node.name || ""}`;
}

function textSize(node) {
  if (node.type === "start" || node.type === "end") {
    return { width: EVENT_SIZE, height: EVENT_SIZE };
  }

  if (node.type === "exclusiveGateway") {
    return { width: GATEWAY_SIZE, height: GATEWAY_SIZE };
  }

  const label = displayName(node);
  const lines = wrapText(label, 22);
  const len = label.length;

  const width = Math.max(
    TASK_MIN_W,
    Math.min(TASK_MAX_W, 125 + Math.min(len, 55) * 2.0)
  );

  const height = Math.max(
    TASK_MIN_H,
    Math.min(TASK_MAX_H, 34 + lines.length * 18)
  );

  return { width, height };
}

function buildMaps(workflow) {
  const nodes = new Map(workflow.nodes.map((n) => [n.id, n]));
  const outgoing = new Map();
  const incoming = new Map();

  for (const node of workflow.nodes) {
    outgoing.set(node.id, []);
    incoming.set(node.id, []);
  }

  workflow.flows.forEach((flow, index) => {
    const enriched = { ...flow, id: flowId(index), index };
    if (!outgoing.has(flow.source)) outgoing.set(flow.source, []);
    if (!incoming.has(flow.target)) incoming.set(flow.target, []);
    outgoing.get(flow.source).push(enriched);
    incoming.get(flow.target).push(enriched);
  });

  return { nodes, outgoing, incoming };
}

function findMainPath(workflow) {
  const { nodes, outgoing } = buildMaps(workflow);
  const path = [];
  const seen = new Set();

  let current = "START";

  while (current && !seen.has(current)) {
    seen.add(current);
    path.push(current);

    if (current === "END") break;

    const outs = outgoing.get(current) || [];

    let next =
      outs.find((f) => f.kind === "main") ||
      outs.find((f) => (f.name || "").toLowerCase() === "no") ||
      outs.find((f) => f.target && !seen.has(f.target));

    if (!next) break;

    current = next.target;
  }

  // Add any missing nodes in numeric order, so isolated branch nodes still appear.
  const remaining = workflow.nodes
    .map((n) => n.id)
    .filter((id) => !seen.has(id))
    .sort((a, b) => parseNumber(nodes.get(a)?.number) - parseNumber(nodes.get(b)?.number));

  return [...path, ...remaining];
}

function buildSpineLayout(workflow) {
  const lanes = workflow.lanes || [];
  const laneCount = Math.max(lanes.length, 1);

  const laneByName = new Map();
  lanes.forEach((name, index) => {
    laneByName.set(name, {
      id: `Lane_${index + 1}`,
      name,
      index,
    });
  });

  const order = findMainPath(workflow);
  const nodeById = new Map(workflow.nodes.map((n) => [n.id, n]));

  // Column by main order.
  const colByNode = new Map();
  order.forEach((id, index) => {
    colByNode.set(id, index);
  });

  // If a branch target is not in the main path, place it one column after source.
  for (const flow of workflow.flows) {
    if (!colByNode.has(flow.target) && colByNode.has(flow.source)) {
      colByNode.set(flow.target, colByNode.get(flow.source) + 1);
    }
  }

  // Fallback columns.
  for (const node of workflow.nodes) {
    if (!colByNode.has(node.id)) {
      colByNode.set(node.id, Math.max(0, colByNode.size));
    }
  }

  const sizes = new Map();
  for (const node of workflow.nodes) {
    sizes.set(node.id, textSize(node));
  }

  // Compute column widths.
  const columns = new Map();

  for (const node of workflow.nodes) {
    const col = colByNode.get(node.id);
    const size = sizes.get(node.id);

    if (!columns.has(col)) columns.set(col, { width: 0, nodes: [] });

    columns.get(col).width = Math.max(columns.get(col).width, size.width);
    columns.get(col).nodes.push(node.id);
  }

  const sortedCols = [...columns.keys()].sort((a, b) => a - b);

  const colX = new Map();
  let cursorX = MARGIN + LANE_LABEL_W + 40;

  for (const col of sortedCols) {
    const info = columns.get(col);
    colX.set(col, cursorX);
    cursorX += info.width + COL_GAP;
  }

  const naturalW = cursorX + MARGIN;
  const naturalH = A4_H;

  const finalPageW = Math.max(A4_W, naturalW + EXTRA_CANVAS_PAD);
  const finalPageH = Math.max(A4_H, naturalH);

  const pageX = MARGIN;
  const pageY = MARGIN;
  const pageW = finalPageW - 2 * MARGIN;
  const pageH = finalPageH - 2 * MARGIN;
  const laneH = pageH / laneCount;

  const finalLanes = lanes.map((name, index) => ({
    id: `Lane_${index + 1}`,
    name,
    index,
    x: pageX,
    y: pageY + index * laneH,
    width: pageW,
    height: laneH,
  }));

  const finalNodes = new Map();

  // Put each node into its lane row and assigned column.
  for (const node of workflow.nodes) {
    const lane = laneByName.get(node.lane) || [...laneByName.values()][0];
    const laneBox = finalLanes.find((l) => l.id === lane.id);
    const size = sizes.get(node.id);
    const col = colByNode.get(node.id);
    const x = colX.get(col);
    const y = laneBox.y + (laneBox.height - size.height) / 2;

    finalNodes.set(node.id, {
      ...node,
      lane,
      x,
      y,
      width: size.width,
      height: size.height,
      cx: x + size.width / 2,
      cy: y + size.height / 2,
      left: x,
      right: x + size.width,
      top: y,
      bottom: y + size.height,
    });
  }

  return {
    lanes: finalLanes,
    finalNodes,
    pageWidth: finalPageW,
    pageHeight: finalPageH,
    isA4: finalPageW === A4_W && finalPageH === A4_H,
  };
}

function edgeWaypoints(source, target, flow) {
  const pts = [];
  if (!source || !target) return pts;

  const sameLane = source.lane.id === target.lane.id;

  if (flow.kind === "loopback" || target.cx < source.cx) {
    const sx = source.left;
    const sy = source.cy;
    const tx = target.right;
    const ty = target.cy;
    const loopX = Math.min(sx, tx) - 55;
    const loopY = Math.min(sy, ty) - 55;

    pts.push([sx, sy]);
    pts.push([loopX, sy]);
    pts.push([loopX, loopY]);
    pts.push([tx + 35, loopY]);
    pts.push([tx + 35, ty]);
    pts.push([tx, ty]);
    return pts;
  }

  const sx = source.right;
  const sy = source.cy;
  const tx = target.left;
  const ty = target.cy;

  pts.push([sx, sy]);

  if (!sameLane || Math.abs(sy - ty) > 8) {
    const mx = (sx + tx) / 2;
    pts.push([mx, sy]);
    pts.push([mx, ty]);
  }

  pts.push([tx, ty]);

  return pts;
}

function labelPositionForFlow(source, target, pts) {
  if (!source || !target || !pts.length) return null;

  const mid = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];

  return {
    x: mid[0] + 8,
    y: mid[1] - 8,
  };
}

function generateBpmn(workflow, layout) {
  const lanes = layout.lanes;
  const finalNodes = layout.finalNodes;

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_1" targetNamespace="http://example.com/procedure-to-visio">\n`;
  xml += `  <bpmn:process id="Process_1" name="${esc(workflow.title)}" isExecutable="false">\n`;
  xml += `    <bpmn:laneSet id="LaneSet_1">\n`;

  for (const lane of lanes) {
    xml += `      <bpmn:lane id="${lane.id}" name="${esc(lane.name)}">\n`;

    for (const node of workflow.nodes.filter((n) => n.lane === lane.name)) {
      xml += `        <bpmn:flowNodeRef>${esc(node.id)}</bpmn:flowNodeRef>\n`;
    }

    xml += `      </bpmn:lane>\n`;
  }

  xml += `    </bpmn:laneSet>\n`;

  for (const node of workflow.nodes) {
    xml += `    <${nodeTag(node.type)} id="${esc(node.id)}" name="${esc(displayName(node))}"/>\n`;
  }

  workflow.flows.forEach((flow, i) => {
    const name = flow.name ? ` name="${esc(flow.name)}"` : "";
    xml += `    <bpmn:sequenceFlow id="${flowId(i)}" sourceRef="${esc(flow.source)}" targetRef="${esc(flow.target)}"${name}/>\n`;
  });

  xml += `  </bpmn:process>\n`;

  xml += `  <bpmndi:BPMNDiagram id="BPMNDiagram_1">\n`;
  xml += `    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">\n`;

  for (const lane of lanes) {
    xml += `      <bpmndi:BPMNShape id="BPMNShape_${lane.id}" bpmnElement="${lane.id}" isHorizontal="true">\n`;
    xml += `        <dc:Bounds x="${lane.x.toFixed(2)}" y="${lane.y.toFixed(2)}" width="${lane.width.toFixed(2)}" height="${lane.height.toFixed(2)}"/>\n`;
    xml += `      </bpmndi:BPMNShape>\n`;
  }

  for (const node of workflow.nodes) {
    const n = finalNodes.get(node.id);
    if (!n) continue;

    xml += `      <bpmndi:BPMNShape id="BPMNShape_${esc(node.id)}" bpmnElement="${esc(node.id)}">\n`;
    xml += `        <dc:Bounds x="${n.x.toFixed(2)}" y="${n.y.toFixed(2)}" width="${n.width.toFixed(2)}" height="${n.height.toFixed(2)}"/>\n`;
    xml += `      </bpmndi:BPMNShape>\n`;
  }

  workflow.flows.forEach((flow, i) => {
    const source = finalNodes.get(flow.source);
    const target = finalNodes.get(flow.target);
    const pts = edgeWaypoints(source, target, flow);

    xml += `      <bpmndi:BPMNEdge id="BPMNEdge_${flowId(i)}" bpmnElement="${flowId(i)}">\n`;

    for (const [x, y] of pts) {
      xml += `        <di:waypoint x="${x.toFixed(2)}" y="${y.toFixed(2)}"/>\n`;
    }

    if (flow.name) {
      const pos = labelPositionForFlow(source, target, pts);

      if (pos) {
        xml += `        <bpmndi:BPMNLabel>\n`;
        xml += `          <dc:Bounds x="${pos.x.toFixed(2)}" y="${pos.y.toFixed(2)}" width="32" height="16"/>\n`;
        xml += `        </bpmndi:BPMNLabel>\n`;
      }
    }

    xml += `      </bpmndi:BPMNEdge>\n`;
  });

  xml += `    </bpmndi:BPMNPlane>\n`;
  xml += `  </bpmndi:BPMNDiagram>\n`;
  xml += `</bpmn:definitions>\n`;

  return xml;
}

function generateSvg(workflow, layout) {
  const lanes = layout.lanes;
  const finalNodes = layout.finalNodes;
  const pageW = layout.pageWidth || A4_W;
  const pageH = layout.pageHeight || A4_H;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}" height="${pageH}" viewBox="0 0 ${pageW} ${pageH}">`;

  svg += `<rect x="0" y="0" width="${pageW}" height="${pageH}" fill="white"/>`;
  svg += `<rect x="${MARGIN}" y="${MARGIN}" width="${pageW - 2 * MARGIN}" height="${pageH - 2 * MARGIN}" fill="white" stroke="#111"/>`;

  for (const lane of lanes) {
    svg += `<rect x="${lane.x}" y="${lane.y}" width="${lane.width}" height="${lane.height}" fill="none" stroke="#999"/>`;
    svg += `<text x="${lane.x + 20}" y="${lane.y + lane.height / 2}" font-size="12" text-anchor="middle" transform="rotate(-90 ${lane.x + 20} ${lane.y + lane.height / 2})">${esc(lane.name)}</text>`;
  }

  svg += `<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#333"/></marker></defs>`;

  for (const flow of workflow.flows) {
    const source = finalNodes.get(flow.source);
    const target = finalNodes.get(flow.target);
    const pts = edgeWaypoints(source, target, flow);

    if (!pts.length) continue;

    svg += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#333" stroke-width="1.5" marker-end="url(#arrow)"/>`;

    if (flow.name) {
      const pos = labelPositionForFlow(source, target, pts);

      if (pos) {
        svg += `<rect x="${pos.x - 4}" y="${pos.y - 12}" width="30" height="16" fill="white"/>`;
        svg += `<text x="${pos.x}" y="${pos.y}" font-size="11">${esc(flow.name)}</text>`;
      }
    }
  }

  for (const node of workflow.nodes) {
    const n = finalNodes.get(node.id);
    if (!n) continue;

    if (node.type === "start" || node.type === "end") {
      svg += `<circle cx="${n.cx}" cy="${n.cy}" r="${n.width / 2}" fill="${node.type === "start" ? "#d7ff8a" : "#ff8a8a"}" stroke="#111"/>`;
      svg += `<text x="${n.cx}" y="${n.cy + n.height / 2 + 16}" font-size="10" text-anchor="middle">${esc(node.name)}</text>`;
      continue;
    }

    if (node.type === "exclusiveGateway") {
      const cx = n.cx;
      const cy = n.cy;
      const r = n.width / 2;

      svg += `<polygon points="${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}" fill="#ffffb3" stroke="#111"/>`;
      svg += `<text x="${cx}" y="${cy + r + 18}" font-size="10" text-anchor="middle">${esc(node.name).slice(0, 40)}</text>`;
      continue;
    }

    svg += `<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="8" fill="#f9fbff" stroke="#006fb2" stroke-width="2"/>`;

    const lines = wrapText(displayName(node), 22);
    const lineHeight = 13;
    const startY = n.cy - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, idx) => {
      svg += `<text x="${n.cx}" y="${startY + idx * lineHeight}" font-size="10" text-anchor="middle" dominant-baseline="middle">${esc(line)}</text>`;
    });
  }

  svg += `</svg>`;
  return svg;
}

async function main() {
  const [input, outBpmn, outSvg] = process.argv.slice(2);

  if (!input || !outBpmn || !outSvg) {
    console.error("Usage: node layout_workflow.js <workflow.json> <out.bpmn> <out.svg>");
    process.exit(2);
  }

  const workflow = JSON.parse(fs.readFileSync(input, "utf8"));

  workflow.nodes = workflow.nodes.map((node) => ({
    ...node,
    id: safeId(node.id, "N"),
  }));

  workflow.flows = workflow.flows.map((flow) => ({
    ...flow,
    source: safeId(flow.source, "N"),
    target: safeId(flow.target, "N"),
  }));

  const layout = buildSpineLayout(workflow);

  fs.writeFileSync(outBpmn, generateBpmn(workflow, layout), "utf8");
  fs.writeFileSync(outSvg, generateSvg(workflow, layout), "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});