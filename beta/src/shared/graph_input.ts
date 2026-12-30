import type { Card, Connection, Reading, Transfer } from "./graph_reading";
import { THEMES, type StateName } from "./design_tokens";
import type { LinkDirection } from "./types";

type Row = Record<string, unknown>;
function row(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("オブジェクトが必要です。");
  return value as Row;
}
const string = (value: unknown) => (typeof value === "string" ? value : "");
function key(value: unknown): string {
  const id = typeof value === "number" ? String(value) : string(value);
  if (!id) throw new Error("要素の識別子がありません。");
  return id;
}
function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) throw new Error("要素の配列がありません。");
  return value.map(row);
}
function canvasDirection(edge: Row): LinkDirection {
  const start = edge.fromEnd === "arrow",
    end = (edge.toEnd ?? "arrow") === "arrow";
  return start ? (end ? "both" : "backward") : end ? "forward" : "none";
}
function position(n: Row) {
  const coord = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  return { x: coord(n.x), y: coord(n.y) };
}
const location = (r: Row) => [string(r.source_file), string(r.source_location)].filter(Boolean).join(" · ");

/** Reading a diagram does not grant it permission to write a node or open a URL. */
export function importGraph(input: unknown, file: string): Reading {
  const data = row(input),
    raw = rows(data.nodes);
  const native = data.format === "M3E.reading.v1";
  const canvas = !native && (file.endsWith(".canvas") || raw.some((n) => "type" in n && "x" in n && "y" in n));
  const lean = !native && !canvas && raw.some((n) => "module" in n || Array.isArray(n.dependencies));
  if (!native && !lean && !canvas && !Array.isArray(data.links)) throw new Error("対応する形式ではありません。");
  const metadata = lean && data.metadata ? row(data.metadata) : {};
  const project = string(metadata.projectName);
  const nodes: Card[] = [],
    edges: Connection[] = [],
    transfers: Transfer[] = [];
  const ids = new Set<string>(),
    lines = new Set<string>();
  const groups = canvas ? raw.filter((n) => n.type === "group") : [];
  for (const n of raw) {
    const id = key(n.id ?? n.name);
    if (ids.has(id)) throw new Error("同じ識別子の要素があります。");
    ids.add(id);
    if (native) {
      nodes.push({
        id,
        tone: Object.prototype.hasOwnProperty.call(THEMES.light.states, n.tone as string)
          ? (n.tone as StateName)
          : undefined,
        title: string(n.title),
        body: string(n.body),
        kind: string(n.kind),
        group: string(n.group),
        ...position(n),
        source: string(n.source) || undefined,
        state: string(n.state) || undefined,
        attention: string(n.attention) || undefined,
      });
    } else if (canvas) {
      const file = string(n.file),
        text = string(n.text),
        url = string(n.url);
      const group = groups.find(
        (g) =>
          g !== n &&
          Number(g.x) <= Number(n.x) &&
          Number(g.y) <= Number(n.y) &&
          Number(n.x) + Number(n.width) <= Number(g.x) + Number(g.width) &&
          Number(n.y) + Number(n.height) <= Number(g.y) + Number(g.height),
      );
      nodes.push({
        id,
        title: string(n.label) || file.split("/").pop()?.replace(/\.md$/i, "") || text.split("\n")[0] || url || "グループ",
        kind: string(n.type),
        body: text || file || url,
        group: string(group?.label),
        ...position(n),
        source: file || url,
      });
    } else if (lean) {
      // Lean Atlas serializes Lean.Name as id. shortName alone is ambiguous across namespaces.
      const module = string(n.filePath) || string(n.module);
      const source = module && Number.isInteger(n.lineStart) ? module + " · L" + n.lineStart : module;
      const meta = n.meta ? row(n.meta) : {};
      nodes.push({
        id,
        title: string(n.name) || string(n.id) || string(n.shortName) || string(n.label) || "無題",
        kind: string(n.kind) || "definition",
        group: module,
        body: [
          string(n.statement) || string(n.signature) || string(n.description),
          string(meta.summary),
          [project, metadata.leanVersion && "Lean " + string(metadata.leanVersion)].filter(Boolean).join(" · "),
        ].filter(Boolean).join("\n"),
        source,
        ...(n.hasSorry === true ? { state: "sorry あり", tone: "awaiting" as const } : {}),
      });
    } else {
      nodes.push({
        id,
        title: string(n.name) || string(n.label) || "無題",
        kind: string(n.kind) || string(n.file_type) || "code",
        group: string(n.module) || string(n.source_file),
        body: string(n.statement) || string(n.signature) || string(n.description),
        source: location(n) || string(n.module),
      });
    }
  }
  let inputs = rows(data.edges ?? data.links ?? []);
  if (lean && !inputs.length)
    inputs = raw.flatMap((n) =>
      Array.isArray(n.dependencies) ? n.dependencies.map((target) => ({ source: n.id ?? n.name, target })) : [],
    );
  for (const e of inputs) {
    const from = key(native ? e.from : canvas ? e.fromNode : (e._src ?? e.source));
    const to = key(native ? e.to : canvas ? e.toNode : (e._tgt ?? e.target));
    if (!ids.has(from) || !ids.has(to)) throw new Error("接続先が一覧に存在しません。");
    const id = native || canvas ? key(e.id) : String(edges.length);
    if (lines.has(id)) throw new Error("同じ識別子の線があります。");
    lines.add(id);
    const type = native ? string(e.type) : canvas ? string(e.label) || "接続" : lean ? string(e.kind) || "使用" : string(e.relation) || "関係";
    const direction = native
      ? string(e.direction)
      : canvas
        ? canvasDirection(e)
        : lean || ["calls", "imports_from", "inherits", "uses"].includes(type)
          ? "backward"
          : "none";
    if (direction !== "forward" && direction !== "backward" && direction !== "both" && direction !== "none")
      throw new Error("線の向きが不正です。");
    edges.push({
      id,
      from,
      to,
      type,
      direction,
      ...(native && e.parent === true ? { parent: true } : {}),
      evidence: native ? string(e.evidence) : location(e) || string(e.label) || string(e.confidence),
      inferred: native ? e.inferred === true : !canvas && !lean && e.confidence !== "EXTRACTED",
    });
  }
  if (native)
    for (const t of rows(data.transfers ?? [])) {
      if (!ids.has(key(t.from)) || !ids.has(key(t.to))) throw new Error("通信の端点がありません。");
      transfers.push({
        from: key(t.from),
        to: key(t.to),
        sent: string(t.sent),
        received: string(t.received) || undefined,
        read: string(t.read) || undefined,
        state: string(t.state),
        body: string(t.body),
      });
    }
  return {
    format: "M3E.reading.v1",
    partial: native && data.partial === true,
    origin: native ? key(data.origin) : project ? JSON.stringify(["Lean Atlas", project]) : file,
    time: string(data.time) || new Date().toISOString(),
    nodes,
    edges,
    transfers,
  };
}

/** A new document for the existing file importer. Outside identifiers are provenance only.
 * Canvas groups describe positions and never confer ownership of a note. */
export function newGraphMap(view: Reading, title: string, allocate: () => string) {
  const rootId = allocate();
  const state: import("./types").AppState = { rootId, nodes: {}, links: {} };
  const node = (id: string, text: string, parentId: string | null): import("./types").TreeNode => {
    const created = {
      id,
      text,
      parentId,
      children: [] as string[],
      attributes: {} as Record<string, string>,
      details: "",
      note: "",
      link: "",
      collapsed: false,
    };
    state.nodes[id] = created;
    if (parentId) state.nodes[parentId].children.push(id);
    return created;
  };
  node(rootId, title, null);
  const identity = new Map<string, string>();
  for (const n of view.nodes) {
    const id = allocate();
    identity.set(n.id, id);
    const created = node(id, n.title || "無題", rootId);
    created.details = [n.state, n.body, n.source].filter(Boolean).join("\n\n");
    created.attributes = { "source-file": title, "source-key": n.id, "source-kind": n.kind, "source-group": n.group };
    if (n.kind === "file" && n.source && !/^(?:\/|[a-z]+:)|(?:^|\/)\.\.(?:\/|$)/i.test(n.source))
      created.link = "obsidian://open?file=" + encodeURIComponent(n.source);
  }
  for (const e of view.edges) {
    if (e.inferred || e.parent) continue;
    const from = identity.get(e.from),
      to = identity.get(e.to);
    if (!from || !to || from === to) throw new Error("この線は新規マップに取り込めません。");
    const id = allocate();
    state.links![id] = {
      id,
      sourceNodeId: from,
      targetNodeId: to,
      direction: e.direction,
      label: e.type,
      attributes: { "source-key": e.id, evidence: e.evidence },
    };
  }
  return state;
}
