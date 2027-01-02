import { AGENT_ICON_COLORS } from "../shared/design_tokens";
import { AGENT_ICON_REF } from "../shared/record_model/agent_icon";
import { activityMarks, agentAppearance, lineageColors, stateLabels } from "./agent_appearance";
import type { DirectNode, DirectSceneRequest } from "./direct_types";

export interface NodeDetails {
  title: string;
  fields: [string, string][];
  /** Observed messages, newest first. Identifiers in them are already masked, so none is left out. */
  messages?: string[];
}
export interface NodePresentation {
  legend: typeof legend;
  detailsFor(id: string): NodeDetails | undefined;
}
const legend = {
  title: "Agent 凡例",
  rings: [
    { color: lineageColors.parent, label: "親" }, { color: lineageColors.child, label: "子" },
    { color: lineageColors.both, label: "親と子" },
  ],
  activities: Object.values(activityMarks),
  contextColor: AGENT_ICON_COLORS.context, warningColor: AGENT_ICON_COLORS.contextLow,
};

function details(node: DirectNode, values: ReturnType<typeof agentAppearance>): NodeDetails {
  const { role, task, model, provider, state, activity, contextRemaining, lastActive } = values;
  const fields: [string, string][] = [
    ["役割", role], ["モデル", model], ["提供元", provider],
    ["状態", state ? stateLabels[state] : ""], ["活動", activity ? activityMarks[activity].label : ""],
    ["作業メモリ残量", contextRemaining === undefined ? "" : `${contextRemaining}%`],
    ["仕事", task], ["最終活動", lastActive.replace("T", " ").replace(/(?:\.000)?Z$/, " UTC")],
  ];
  return { title: node.rawText ?? node.text, fields: fields.filter(([, value]) => value !== "") };
}

/** Derive from this scene only. The order is also used by reverse-order hit testing. */
export function prepareNodePresentation(scene: DirectSceneRequest): NodePresentation | undefined {
  const icons = scene.nodes.filter(node => node.extensions.includes(AGENT_ICON_REF) && node.nodeType !== "alias");
  if (!icons.length) return undefined;
  const parents = new Set<string>(), children = new Set<string>();
  for (const edge of scene.edges) {
    if (edge.kind !== "graph-link" || edge.relationType !== "m3e:spawned" || edge.visible === false || edge.opacity === 0) continue;
    parents.add(edge.sourceNodeId);
    children.add(edge.targetNodeId);
  }
  const byId = new Map<string, DirectNode>();
  const running: DirectNode[] = [], attention: DirectNode[] = [];
  for (const node of icons) {
    const parent = parents.has(node.id), child = children.has(node.id);
    node.derived = { ...node.derived, lineage: parent ? (child ? "both" : "parent") : child ? "child" : "none" };
    const values = agentAppearance(node.attributes);
    byId.set(node.id, node);
    if (values.activity === "ask" || values.activity === "question") attention.push(node);
    else if (values.state === "running") running.push(node);
  }
  // Disperse anchors links at the portrait. Keep the name clear of horizontal arrows.
  for (const edge of scene.edges) {
    if (edge.kind !== "graph-link" || edge.visible === false || edge.opacity === 0) continue;
    const a = byId.get(edge.sourceNodeId), b = byId.get(edge.targetNodeId);
    if (!a || !b || a.surface !== "scatter") continue;
    const [left, right] = a.visual.x < b.visual.x ? [a, b] : [b, a];
    const dy = right.visual.y - left.visual.y;
    if (Math.abs(dy) < (right.visual.x - left.visual.x) * 0.28) {
      left.derived!.labelOffsetY = (dy > 1 ? -1 : 1) * Math.min(16, left.visual.h / 3);
    }
  }
  if (running.length || attention.length) {
    const raised = new Set([...running, ...attention]);
    scene.nodes = scene.nodes.filter(node => !raised.has(node)).concat(running, attention);
  }
  // Format the fields only for the selected or hovered node.
  return { legend, detailsFor(id) {
    const node = byId.get(id);
    return node && details(node, agentAppearance(node.attributes));
  } };
}
