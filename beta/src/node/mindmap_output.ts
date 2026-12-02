const toon = require("@toon-format/toon") as { encode(value: unknown): string };

export interface MindmapReference {
  uri: string;
  name: string;
  kind: string;
}

export interface MindmapNode extends MindmapReference {
  node_type: string;
  text: string;
  parent_uri: string | null;
  edge_label?: string;
  order: number;
  scope_uri: string;
  content_truncated?: boolean;
}

export interface MindmapRelation {
  uri: string;
  source_uri: string;
  target_uri: string;
  label?: string;
  relation_type?: string;
  direction?: string;
}

export interface MindmapPage {
  root: MindmapReference;
  nodes: MindmapNode[];
  references: MindmapReference[];
  relations: MindmapRelation[];
}

export type MindmapFormat = "MF-T" | "MF-L" | "MF-MM" | "MF-ME" | "MF-MS";

export function encodeToon(value: unknown): string {
  return toon.encode(value);
}

function pageReferences(page: MindmapPage) {
  const names = new Map<string, MindmapReference>();
  for (const item of [page.root, ...page.references, ...page.nodes]) names.set(item.uri, item);
  const ids = new Map([...names.keys()].map((uri, index) => [uri, `n${index}`]));
  return { names, ids };
}

function asToon(page: MindmapPage): string {
  const { names, ids } = pageReferences(page);
  const included = new Set(page.nodes.map((node) => node.uri));
  const get = (uri: string) => ids.get(uri) ?? uri;
  const relations = page.relations.map((edge) => ({
    uri: edge.uri, source: get(edge.source_uri), target: get(edge.target_uri),
    label: edge.label ?? "", type: edge.relation_type ?? "", direction: edge.direction ?? "none",
  }));
  return encodeToon({
    format: "M3E.TOON.v1",
    root: get(page.root.uri),
    nodes: page.nodes.map((node) => ({
      id: get(node.uri), type: node.node_type, label: node.text, scope: get(node.scope_uri),
    })),
    refs: [...names.values()].map((node) => ({ id: get(node.uri), uri: node.uri })),
    anchors: [...names.values()].filter((node) => !included.has(node.uri)).map((node) => ({ id: get(node.uri), label: node.name })),
    edges: page.nodes.flatMap((node) => node.parent_uri === null ? [] : [{
      parent: get(node.parent_uri), child: get(node.uri), order: node.order, label: node.edge_label ?? "",
    }]),
    ...(relations.length ? { links: relations } : {}),
    ...(page.nodes.some((node) => node.content_truncated) ? {
      truncated: page.nodes.filter((node) => node.content_truncated).map((node) => get(node.uri)),
    } : {}),
  });
}

function oneLine(value: string): string {
  return value.replace(/[\r\n\t\u2028\u2029]+/g, " ");
}

function mermaidLabel(value: string): string {
  return oneLine(value).replace(/[&#<>"|()[\]{}\\`]/g, (char) => `#${char.charCodeAt(0)};`) || " ";
}

function forest(page: MindmapPage) {
  const { names, ids } = pageReferences(page);
  const included = new Set(page.nodes.map((node) => node.uri));
  const children = new Map<string, string[]>();
  const roots = new Set<string>();
  for (const node of page.nodes) {
    if (!node.parent_uri || !names.has(node.parent_uri)) {
      roots.add(node.uri);
      continue;
    }
    const siblings = children.get(node.parent_uri) ?? [];
    siblings.push(node.uri);
    children.set(node.parent_uri, siblings);
    if (!included.has(node.parent_uri)) roots.add(node.parent_uri);
  }
  return { roots: [...roots], children, names, ids };
}

function hierarchy(format: "MF-L" | "MF-MM", page: MindmapPage): string {
  const { roots, children, names, ids } = forest(page);
  if (!roots.length) return format === "MF-L" ? "(empty page)" : 'mindmap\n  empty["Empty page"]';
  type Task = { uri: string; level: number; prefix: string; last: boolean };
  const indent = roots.length > 1 && format === "MF-MM" ? 2 : 1;
  const stack: Task[] = roots.map((uri) => ({ uri, level: indent, prefix: "", last: true })).reverse();
  const lines = format === "MF-MM" ? ["mindmap"] : [];
  if (roots.length > 1 && format === "MF-MM") lines.push('  page["Page fragments"]');
  for (let task = stack.pop(); task; task = stack.pop()) {
    const { uri, level, prefix, last } = task;
    const item = names.get(uri)!;
    const text = "text" in item ? String(item.text) : item.name;
    const root = level === indent;
    if (format === "MF-MM") {
      lines.push(`${"  ".repeat(level)}${ids.get(uri)}["${mermaidLabel(text)}"]`);
    } else {
      lines.push(`${prefix}${root ? "" : last ? "└─ " : "├─ "}${oneLine(text)}`);
    }
    const parts = children.get(uri) ?? [];
    const nestedPrefix = root ? prefix : prefix + (last ? "   " : "│  ");
    for (let i = parts.length - 1; i >= 0; i--) {
      stack.push({ uri: parts[i]!, level: level + 1, prefix: nestedPrefix, last: i === parts.length - 1 });
    }
  }
  return lines.join("\n");
}

function flowchart(format: "MF-ME" | "MF-MS", page: MindmapPage): string {
  const { names, ids } = pageReferences(page);
  const nodes = new Map(page.nodes.map((node) => [node.uri, node]));
  const shown = new Set(page.nodes.map((node) => node.uri));
  for (const node of page.nodes) if (node.parent_uri) shown.add(node.parent_uri);
  for (const edge of page.relations) {
    shown.add(edge.source_uri);
    shown.add(edge.target_uri);
  }
  const lines = ["flowchart TD"];
  const label = (uri: string) => mermaidLabel(nodes.get(uri)?.text ?? names.get(uri)?.name ?? "");
  const declaration = (uri: string) => `${ids.get(uri)}["${label(uri)}"]`;
  const pending = new Set([...shown].filter((uri) => ids.has(uri)));
  if (format === "MF-MS") {
    const scopes = new Map<string, string[]>();
    for (const node of page.nodes) {
      const group = scopes.get(node.scope_uri) ?? [];
      group.push(node.uri);
      scopes.set(node.scope_uri, group);
      pending.delete(node.uri);
    }
    let index = 0;
    for (const [scope, uris] of scopes) {
      lines.push(`  subgraph s${index++}["${mermaidLabel(names.get(scope)?.name ?? "scope")}"]`);
      for (const uri of uris) lines.push(`    ${declaration(uri)}`);
      lines.push("  end");
    }
  }
  for (const uri of pending) lines.push(`  ${declaration(uri)}`);
  const draw = (source: string, target: string, symbol: string, text?: string) => {
    if (!ids.has(source) || !ids.has(target)) return;
    lines.push(`  ${ids.get(source)} ${symbol}${text ? `|${mermaidLabel(text)}|` : ""} ${ids.get(target)}`);
  };
  for (const node of page.nodes) if (node.parent_uri) draw(node.parent_uri, node.uri, "-->", node.edge_label);
  for (const edge of page.relations) {
    const { source_uri: source, target_uri: target, direction } = edge;
    if (direction === "backward") draw(target, source, "-.->", edge.label);
    else draw(source, target, direction === "both" ? "<-->" : direction === "none" ? "-.-" : "-.->", edge.label);
  }
  return lines.join("\n");
}

export function formatMindmap(format: MindmapFormat, page: MindmapPage): string {
  if (format === "MF-T") return asToon(page);
  if (format === "MF-L" || format === "MF-MM") return hierarchy(format, page);
  return flowchart(format, page);
}
