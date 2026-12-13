import { readAgentNode } from "../shared/agent_node_data";
import type { AppState } from "../shared/types";
import type { CompiledRule } from "./viewer-filter-script-vm";
import { displayScripts, ruleId } from "./viewer-filter-scripts";

type Assignee = { id: string; name: string; index: number };
const plain = { visible: true, color: null as string | null };
const none: Assignee[] = [];

/** Resolve assignment relations once per scene, then memoize only branches the renderer actually asks for. */
export class ScriptPaint {
  private state?: AppState;
  private rules: CompiledRule[] = [];
  private readonly ownerSlots = new Map<string, number>();
  private direct?: Map<string, Assignee[]>;
  private inherited = new Map<string, Assignee[]>();
  private nodes = new Map<string, typeof plain>();
  private edges = new Map<string, boolean>();
  private failed = new Set<CompiledRule>();
  get active() { return this.rules.length > 0; }
  reset(state: AppState | undefined, rules: CompiledRule[]) {
    this.state = state; this.rules = rules; this.direct = undefined;
    this.inherited.clear(); this.nodes.clear(); this.edges.clear(); this.failed.clear();
  }
  nodeChangeAffectsEdges(id: string) {
    const previous = this.nodes.get(id);
    this.nodes.delete(id);
    return this.ownerSlots.has(id) || (!!previous && previous.visible !== this.node(id).visible);
  }
  link(id: string) { return this.state?.links?.[id]; }
  private owners(id: string): Assignee[] {
    const state = this.state!;
    if (!this.direct) {
      this.direct = new Map();
      const assignments = Object.values(state.links || {}).filter(link => link.relationType === "misc:assigned-to");
      for (const id of [...new Set(assignments.map(link => link.sourceNodeId))].sort()) {
        if (!this.ownerSlots.has(id)) this.ownerSlots.set(id, this.ownerSlots.size);
      }
      for (const link of assignments) {
        const agent = readAgentNode(state.nodes[link.sourceNodeId]);
        if (!agent) continue;
        const owners = this.direct.get(link.targetNodeId) || [];
        if (!owners.some(owner => owner.id === agent.id)) owners.push({ id: agent.id, name: agent.name || agent.title || "担当者", index: this.ownerSlots.get(agent.id)! });
        this.direct.set(link.targetNodeId, owners);
      }
    }
    let cursor: string | null = id;
    const pending: string[] = [];
    const seen = new Set<string>();
    while (cursor && !this.inherited.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor); pending.push(cursor); cursor = state.nodes[cursor]?.parentId ?? null;
    }
    let inherited = cursor ? this.inherited.get(cursor) || none : none;
    for (const key of pending.reverse()) {
      const own = this.direct.get(key);
      if (own) inherited = [...new Map([...inherited, ...own].map(agent => [agent.id, agent])).values()].sort((a,b) => a.id.localeCompare(b.id));
      this.inherited.set(key, inherited);
    }
    return inherited;
  }
  private eval(rule: CompiledRule, part: "node" | "edge", json: string) {
    if (this.failed.has(rule)) return null;
    try { return rule.evaluate(part, json); }
    catch (error) {
      this.failed.add(rule);
      queueMicrotask(() => {
        if (!displayScripts.getSnapshot().active.includes(rule)) return;
        displayScripts.enable(ruleId(rule), false);
        displayScripts.report(new Error(rule.name + "：" + (error instanceof Error ? error.message : String(error))));
      });
      return null;
    }
  }
  node(id: string) {
    const prior = this.nodes.get(id);
    if (prior) return prior;
    const node = this.state?.nodes[id];
    if (!node || !this.active) return plain;
    const assignees = this.owners(id);
    const json = JSON.stringify({ id, name: node.text, nodeType: node.nodeType || "text", parentId: node.parentId,
      attributes: node.attributes, agent: !!readAgentNode(node), assignees, directAssignees: this.direct!.get(id) || none });
    let visible = true, color: string | null = null;
    for (const rule of this.rules) {
      const value = this.eval(rule, "node", json);
      if (value === false) visible = false;
      if (typeof value === "string") color = value;
    }
    const paint = {visible, color}; this.nodes.set(id, paint); return paint;
  }
  edge(source: string, target: string, linkId?: string | null) {
    if (!this.active) return true;
    if (!this.node(source).visible || !this.node(target).visible) return false;
    const key = linkId ? "link:" + linkId : "parent:" + target;
    const previous = this.edges.get(key);
    if (previous !== undefined) return previous;
    const link = linkId ? this.state?.links?.[linkId] : undefined;
    const child = this.state?.nodes[target];
    const json = JSON.stringify({ kind: linkId ? "relation" : "parent", source, target,
      relationType: linkId ? link?.relationType : child?.edgeRelationType, attributes: link ? link.attributes : child?.edgeAttributes });
    const visible = this.rules.every(rule => rule.kind !== "filter" || this.eval(rule, "edge", json) !== false);
    this.edges.set(key, visible); return visible;
  }
}
