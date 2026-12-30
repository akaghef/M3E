import { carriesTask, taskStatus, TASK_ATTR, parseAssignee } from "./task_node";
import { normalizeNodeDrawStyle } from "./node_draw_port";
import { NODE_STATUS_STATE, type StateName } from "./design_tokens";
import type { AppState, GraphLink, LinkDirection } from "./types";
import { computeDagRank } from "./dag_rank";
import type { OrrerySnapshot } from "./orrery_seam_interface";
import { orreryMessageText } from "./orrery_observation";

export interface Card {
  id: string;
  title: string;
  body: string;
  kind: string;
  group: string;
  x?: number;
  y?: number;
  source?: string;
  state?: string;
  attention?: string;
  tone?: StateName;
}
export interface Connection {
  id: string;
  from: string;
  to: string;
  direction: LinkDirection;
  type: string;
  evidence: string;
  inferred: boolean;
  parent?: boolean;
}
export interface Transfer {
  from: string;
  to: string;
  sent: string;
  received?: string;
  read?: string;
  state: string;
  body: string;
}
export interface Reading {
  format: "M3E.reading.v1";
  origin: string;
  time: string;
  nodes: Card[];
  edges: Connection[];
  transfers: Transfer[];
  partial?: boolean;
}
export function slice(read: Reading, include: ReadonlySet<string>, inferred = true): Reading {
  return {
    ...read,
    partial: read.partial || include.size !== read.nodes.length || (!inferred && read.edges.some((e) => e.inferred)),
    nodes: read.nodes.filter((n) => include.has(n.id)),
    edges: read.edges.filter((e) => include.has(e.from) && include.has(e.to) && (inferred || !e.inferred)),
    transfers: read.transfers.filter((t) => include.has(t.from) && include.has(t.to)),
  };
}

export function readMap(
  origin: string,
  state: AppState,
  positions: Record<string, { x: number; y: number }>,
  ids: readonly string[],
  include: (e: GraphLink) => boolean,
  observation?: OrrerySnapshot,
): Reading {
  const nodes: Card[] = [],
    edges: Connection[] = [],
    transfers: Transfer[] = [];
  const visible = new Set(ids);
  const actors = new Map(observation?.actors.map((a) => [a.id, a]));
  const requests = new Map<string, string[]>();
  for (const a of observation?.attention ?? []) {
    if (a.state !== "open") continue;
    const list = requests.get(a.actorId) ?? [];
    list.push(a.text);
    requests.set(a.actorId, list);
  }
  const states = {
    starting: "開始",
    thinking: "思考中",
    "tool-running": "実行中",
    "awaiting-user": "判断待ち",
    blocked: "停止",
    idle: "待機",
    completed: "完了",
    failed: "失敗",
    disconnected: "切断",
    unobservable: "観測不能",
  };
  for (const id of ids) {
    const node = state.nodes[id];
    if (!node) continue;
    const parent = node.parentId && state.nodes[node.parentId];
    const a = actors.get(id),
      pos = positions[id];
    const task = carriesTask(node);
    const progress = { open: "未着手", in_progress: "進行中", blocked: "停止", done: "完了", dropped: "取り下げ" };
    const assignees = task
      ? parseAssignee(node.attributes[TASK_ATTR.assignee]).flatMap((k) =>
          visible.has(k) && state.nodes[k] ? [state.nodes[k].text] : [],
        )
      : [];
    const condition = task && node.attributes[TASK_ATTR.doneCondition];
    const status = normalizeNodeDrawStyle({ legacy: node.attributes }).status;
    nodes.push({
      id,
      tone: status ? NODE_STATUS_STATE[status] : undefined,
      title: node.text || "無題",
      body: [
        node.details,
        node.note,
        a?.title,
        a?.message,
        assignees.length && "担当 " + assignees.join("、"),
        condition && "完了条件 " + condition,
      ]
        .filter(Boolean)
        .join("\n"),
      kind: a ? "担当" : task ? "タスク" : node.nodeType || "text",
      group:
        assignees.join("、") || (parent && visible.has(parent.id) ? parent.text : node.attributes?.["source-group"] || ""),
      x: pos?.x,
      y: pos?.y,
      source: node.link || undefined,
      attention: requests.get(id)?.join("\n"),
      state: a
        ? states[a.observationState === "unobservable" ? "unobservable" : (a.lifecycleState ?? "unobservable")]
        : task
          ? progress[taskStatus(node.attributes)]
          : undefined,
    });
    if (parent && visible.has(parent.id))
      edges.push({
        id: "parent:" + id,
        from: parent.id,
        to: id,
        parent: true,
        type: "親子",
        evidence: "",
        direction: "none",
        inferred: false,
      });
  }
  for (const e of Object.values(state.links ?? {})) {
    if (!visible.has(e.sourceNodeId) || !visible.has(e.targetNodeId) || !include(e)) continue;
    edges.push({
      id: e.id,
      from: e.sourceNodeId,
      to: e.targetNodeId,
      direction: e.direction ?? "none",
      type: e.relationType || e.label || "関係",
      evidence: [e.label, e.attributes?.evidence, e.attributes?.source].filter(Boolean).join(" · "),
      inferred: false,
    });
  }
  for (const e of observation?.evidence ?? []) {
    if (!visible.has(e.sourceActorId) || !visible.has(e.targetActorId)) continue;
    const source = observation?.sources.find((s) => s.id === e.provenance.sourceId && s.hostId === e.provenance.hostId);
    const state = e.readAt
      ? "既読"
      : e.arrivedAt
        ? "受領"
        : source?.state !== "connected"
          ? "観測不能"
          : ["sent", "pending", "queued"].includes(e.deliveryState ?? "")
            ? "受領待ち"
            : "受領未確認";
    transfers.push({
      from: e.sourceActorId,
      to: e.targetActorId,
      sent: e.sentAt,
      received: e.arrivedAt,
      read: e.readAt,
      state,
      body: orreryMessageText(e.body ?? "") || e.subject || e.caption || "",
    });
  }
  transfers.sort((a, b) => Date.parse(a.sent) - Date.parse(b.sent));
  return {
    format: "M3E.reading.v1",
    origin,
    time: observation?.generatedAt ?? new Date().toISOString(),
    nodes,
    edges,
    transfers,
  };
}

export function ends(e: Connection): [string, string] | undefined {
  if (e.direction === "forward") return [e.from, e.to];
  if (e.direction === "backward") return [e.to, e.from];
}
export function analyse(read: Reading) {
  const nodes = new Map(read.nodes.map((n) => [n.id, n]));
  const incident = new Map(read.nodes.map((n) => [n.id, [] as Connection[]]));
  const outgoing = new Map(read.nodes.map((n) => [n.id, [] as Connection[]]));
  const dag = computeDagRank({
    nodeIds: [...nodes.keys()],
    links: read.edges
      .filter((e) => !e.inferred && !e.parent)
      .map((e) => ({ id: e.id, sourceNodeId: e.from, targetNodeId: e.to, direction: e.direction })),
  });
  for (const e of read.edges) {
    incident.get(e.from)?.push(e);
    if (e.to !== e.from) incident.get(e.to)?.push(e);
    const pair = ends(e);
    if (pair && !e.inferred && !e.parent) outgoing.get(pair[0])?.push(e);
  }
  function around(id: string, distance: number) {
    const found = new Set([id]);
    let level = [id];
    while (level.length && distance-- > 0) {
      const next: string[] = [];
      for (const v of level)
        for (const e of incident.get(v) ?? []) {
          const w = v === e.from ? e.to : e.from;
          if (!found.has(w)) {
            next.push(w);
            found.add(w);
          }
        }
      level = next;
    }
    return found;
  }
  // One witness per derived fact. Never feed derived facts back into the query.
  function infer(id: string) {
    const known = new Set([id, ...(incident.get(id) ?? []).map((e) => (e.from === id ? e.to : e.from))]);
    const result: Connection[] = [];
    for (const first of outgoing.get(id) ?? []) {
      const middle = ends(first)![1];
      for (const next of outgoing.get(middle) ?? []) {
        const target = ends(next)![1];
        if (known.has(target)) continue;
        known.add(target);
        result.push({
          id: JSON.stringify(["via", first.id, next.id]),
          from: id,
          to: target,
          direction: "forward",
          type: "間接依存",
          inferred: true,
          evidence: "2段の有向経路 v1 · " + nodes.get(middle)!.title + " 経由",
        });
      }
    }
    return result;
  }
  return { nodes, dag, incident, around, infer };
}

export function compareReadings(before: Reading, after: Reading) {
  if (before.origin !== after.origin) throw new Error("異なる出典は比較できません。");
  const changed = new Map<string, string>();
  function compare<T extends { id: string }>(left: T[], right: T[], record: (v: T, change: string) => void) {
    const old = new Map(left.map((v) => [v.id, v]));
    for (const v of right) {
      const prev = old.get(v.id);
      if (!prev) record(v, "追加");
      else if (JSON.stringify(prev) !== JSON.stringify(v)) {
        record(prev, "変更");
        record(v, "変更");
      }
      old.delete(v.id);
    }
    if (!after.partial) for (const v of old.values()) record(v, "削除");
  }
  const content = (n: Card) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    kind: n.kind,
    group: n.group,
    state: n.state,
    source: n.source,
    attention: n.attention,
    tone: n.tone,
  });
  compare(before.nodes.map(content), after.nodes.map(content), (n, change) => changed.set(n.id, change));
  const edge = (e: Connection) => [e.id, e.type, e.from, e.to, e.direction, e.parent, e.inferred, e.evidence];
  const line = (e: Connection) => ({ id: e.id, from: e.from, to: e.to, values: edge(e) });
  compare(before.edges.map(line), after.edges.map(line), (e, change) => {
    for (const id of [e.from, e.to]) if (!changed.has(id)) changed.set(id, "線の" + change);
  });
  return changed;
}

/** Only a fixed read is exposed to the Viewer. A title match is never a write target. */
export function sameTitleQuery(map: string, title: string) {
  return {
    query: "MATCH (n:M3eNode) WHERE n.f_mapId = $map AND n.f_text = $title RETURN n.f_text AS text",
    params: {map,title}, format:"json",
  };
}
