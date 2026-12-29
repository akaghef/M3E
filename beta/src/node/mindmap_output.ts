const toon = require("@toon-format/toon") as { encode(value: unknown): string };

export interface MindmapReference {
  uri: string;
  name?: string;
  kind: string;
}

export interface MindmapNode extends MindmapReference {
  node_type?: string;
  text?: string;
  parent_uri: string | null;
  edge_label?: string;
  order: number;
  scope_uri: string;
  content_truncated?: boolean;
  [key: string]: unknown;
}

export interface MindmapRelation {
  uri: string;
  source_uri: string;
  target_uri: string;
  label?: string;
  relation_type?: string;
  direction?: string;
  details?: string;
  attributes?: Record<string, unknown>;
  reified_uri?: string;
}

export const MINDMAP_PROPERTIES = [
  "text", "node_type", "details", "note", "attributes", "link", "certainty", "collapsed", "scope",
  "target_uri", "alias_access", "is_broken", "edge_label", "relation_label", "relation_type", "direction",
  "extensions", "derived",
] as const;

export type MindmapProperty = typeof MINDMAP_PROPERTIES[number];

export interface MindmapPage {
  properties?: readonly MindmapProperty[];
  root: MindmapReference;
  nodes: MindmapNode[];
  references: MindmapReference[];
  relations: MindmapRelation[];
}

export type MindmapFormat = "MF-T" | "MF-L" | "MF-MM" | "MF-ME" | "MF-MS";

export function encodeToon(value: unknown): string {
  return toon.encode(value);
}

function mapUriOf(uri: string) {
  return uri.split("/").slice(0, 4).join("/");
}

function persistentId(uri: string) {
  return decodeURIComponent(uri.slice(uri.lastIndexOf("/") + 1));
}

function pageReferences(page: MindmapPage) {
  const mapUri = mapUriOf(page.root.uri);
  const names = new Map<string, MindmapReference>();
  for (const item of [page.root, ...page.references, ...page.nodes]) names.set(item.uri, item);
  const ids = new Map<string, string>();
  let next = 1;
  for (const uri of names.keys()) ids.set(uri, uri === mapUri ? "m" : `n${next++}`);
  return { names, ids, mapUri };
}

function asToon(page: MindmapPage): string {
  const { names, ids, mapUri } = pageReferences(page);
  const get = (uri: string) => {
    const id = ids.get(uri);
    if (!id) throw new Error("The mindmap page lacks a reference for an endpoint.");
    return id;
  };
  const relationIds = page.relations.map((edge, index) => [`r${index + 1}`, persistentId(edge.uri)]);
  const returned = new Set(page.nodes.map((node) => node.uri));
  const anchors = [...names.values()].filter((node) => !returned.has(node.uri)).map((node) => get(node.uri));
  const scopes = [...names.values()].filter((node) => node.kind === "scope").map((node) => get(node.uri));
  const fields: Record<string, unknown> = {};
  for (const property of page.properties ?? ["text"]) {
    const values = property === "relation_type" || property === "relation_label" || property === "direction"
      ? page.relations.map((edge, index) => [`r${index + 1}`, property === "relation_label" ? edge.label : edge[property]])
      : [...names.values()].map((ref) => {
          const node = ref as MindmapNode;
          const value = property === "text" ? node.text ?? ref.name : node[property];
          return [get(ref.uri), property === "scope" && typeof value === "string" ? get(value) : value];
        });
    if (property === "details" || property === "attributes") values.push(...page.relations.flatMap((edge, index) => {
      const value = edge[property];
      return value && (typeof value !== "object" || Object.keys(value).length) ? [[`r${index + 1}`, value]] : [];
    }));
    const selected = values.filter(([, value]) => value !== undefined);
    if (selected.length) fields[property] = Object.fromEntries(selected);
  }
  const reified = Object.fromEntries(page.relations.flatMap((edge, index) => typeof edge.reified_uri === "string" ? [[`r${index + 1}`, persistentId(edge.reified_uri)]] : []));
  return encodeToon({
    format: "M3E.TOON.v1",
    map: persistentId(mapUri),
    root: get(page.root.uri),
    ids: Object.fromEntries([
      ...[...ids].filter(([uri]) => uri !== mapUri).map(([uri, short]) => [short, persistentId(uri)]),
      ...relationIds,
    ]),
    ...(page.nodes.some((node) => node.uri === mapUri) ? { map_node: true } : {}),
    ...(anchors.length ? { anchors } : {}),
    ...(scopes.length ? { scopes } : {}),
    tree: page.nodes.flatMap((node) => node.parent_uri ? [`${get(node.parent_uri)}->${get(node.uri)}`] : []),
    ...(page.relations.length ? {
      relations: page.relations.map((edge, index) => `r${index + 1}:${get(edge.source_uri)}->${get(edge.target_uri)}`),
    } : {}),
    ...fields,
    ...(Object.keys(reified).length ? { reified } : {}),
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

function hasProperty(page: MindmapPage, property: MindmapProperty): boolean {
  return page.properties?.includes(property) ?? property === "text";
}

function labelOf(ref: MindmapReference, id: string, showText: boolean): string {
  return showText ? (ref as MindmapNode).text ?? ref.name ?? id : id;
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
    const text = labelOf(item, ids.get(uri)!, hasProperty(page, "text"));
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
  const label = (uri: string) => mermaidLabel(labelOf(nodes.get(uri) ?? names.get(uri)!, ids.get(uri)!, hasProperty(page, "text")));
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
      lines.push(`  subgraph s${index++}["${mermaidLabel((hasProperty(page, "text") ? names.get(scope)?.name : ids.get(scope)) ?? "scope")}"]`);
      for (const uri of uris) lines.push(`    ${declaration(uri)}`);
      lines.push("  end");
    }
  }
  for (const uri of pending) lines.push(`  ${declaration(uri)}`);
  const draw = (source: string, target: string, symbol: string, text?: string) => {
    if (!ids.has(source) || !ids.has(target)) return;
    lines.push(`  ${ids.get(source)} ${symbol}${text ? `|${mermaidLabel(text)}|` : ""} ${ids.get(target)}`);
  };
  for (const node of page.nodes) {
    if (node.parent_uri) draw(node.parent_uri, node.uri, "-->", hasProperty(page, "edge_label") ? node.edge_label : undefined);
  }
  for (const edge of page.relations) {
    const { source_uri: source, target_uri: target } = edge;
    const direction = hasProperty(page, "direction") ? edge.direction : undefined;
    const label = hasProperty(page, "relation_label") ? edge.label : undefined;
    if (direction === "backward") draw(target, source, "-.->", label);
    else draw(source, target, direction === "both" ? "<-->" : direction === "forward" ? "-.->" : "-.-", label);
  }
  return lines.join("\n");
}

export function formatMindmap(format: MindmapFormat, page: MindmapPage): string {
  if (format === "MF-T") return asToon(page);
  if (format === "MF-L" || format === "MF-MM") return hierarchy(format, page);
  return flowchart(format, page);
}
