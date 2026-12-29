import type { AppState, GraphLink, TreeNode } from "./types";
import type { DetailsPreviewNode } from "./node_details_preview";
import { edgeScopeRootOf } from "./scope_plane";
import type { ExtensionDefRecord } from "./record_model/types";

export const LINK_DETAILS_ATTRIBUTE = "m3e:details";
export const REIFIED_EXTENSION = "m3e:relationEdge:reified";
export const REIFIED_NODE_ATTRIBUTE = `${REIFIED_EXTENSION}/node`;
export const REIFIED_EDGES_ATTRIBUTE = "m3e:reified-edges";
export const REIFIED_EXTENSION_DEF: ExtensionDefRecord = {
  kind: "extensionDef", name: REIFIED_EXTENSION, version: 1, target: "relationEdge",
  label: "実体化", fields: [{ name: "node", type: "nodeRef", required: true }], rev: 1,
};
type Nodes = Readonly<Record<string, DetailsPreviewNode>>;
export function edgeEndpointName(id: string, nodes: Nodes): string {
  const node = nodes[id];
  const text = node?.text;
  return text?.replace(/\s+/gu, " ").trim() || "無題";
}
export class ReifyEdgeError extends Error {
  constructor(readonly reason: "missing-edge" | "duplicate-id" | "invalid-parent" | "missing-scope") { super(reason); }
}

export function reifiedNodeId(link: Pick<GraphLink, "attributes" | "extensions">, nodes: Nodes): string | undefined {
  const id = link.attributes?.[REIFIED_NODE_ATTRIBUTE];
  return link.extensions?.includes(`${REIFIED_EXTENSION}@1`) && id && nodes[id] && nodes[id]!.nodeType !== "alias" ? id : undefined;
}

/** One naming rule for a preview and the initial, subsequently independent node name. */
export function edgeDetailsTitle(link: GraphLink, nodes: Nodes): string {
  const reified = reifiedNodeId(link, nodes);
  if (reified) return edgeEndpointName(reified, nodes);
  const arrow = { forward: "→", backward: "←", both: "↔", none: "—" }[link.direction ?? "none"];
  const label = link.label?.replace(/\s+/gu, " ").trim();
  return `${edgeEndpointName(link.sourceNodeId, nodes)} ${arrow} ${edgeEndpointName(link.targetNodeId, nodes)}${label && Array.from(label).length <= 40 ? `（${label}）` : ""}`;
}

export function edgeDetailsBody(link: GraphLink, nodes: Nodes): string {
  const id = reifiedNodeId(link, nodes);
  return (id ? nodes[id]!.details : link.attributes?.[LINK_DETAILS_ATTRIBUTE]) ?? "";
}

export function resolveEdgeDetailsPreview(link: GraphLink | undefined, nodes: Nodes): { title: string; body: string } | null {
  if (!link) return null;
  const body = edgeDetailsBody(link, nodes);
  return body.trim() ? { title: edgeDetailsTitle(link, nodes), body } : null;
}

/** The common plane when one endpoint is its root, otherwise the source endpoint's plane. */
export function relationEdgeScope(state: Pick<AppState, "nodes" | "rootId">, link: GraphLink): string {
  const source = edgeScopeRootOf(state.nodes, state.rootId, link.sourceNodeId);
  const target = edgeScopeRootOf(state.nodes, state.rootId, link.targetNodeId);
  return target === link.sourceNodeId ? target : source;
}

/** Pure plan: caller supplies identities and applies these touched records in one normal Command. */
export function reifyEdge(state: AppState, linkId: string, ids: { node: string; folder: string }, parent?: string): {
  nodeId: string; nodes: Record<string, TreeNode>; link?: GraphLink;
} {
  const link = state.links?.[linkId];
  if (!link) throw new ReifyEdgeError("missing-edge");
  const existing = reifiedNodeId(link, state.nodes);
  if (existing) return { nodeId: existing, nodes: {} };
  const nodes: Record<string, TreeNode> = {};
  const create = (id: string, parentId: string, text: string): TreeNode => {
    if (state.nodes[id] || nodes[id]) throw new ReifyEdgeError("duplicate-id");
    const owner = nodes[parentId] ?? state.nodes[parentId];
    if (!owner || owner.nodeType === "alias") throw new ReifyEdgeError("invalid-parent");
    nodes[parentId] = { ...owner, children: [...owner.children, id] };
    return nodes[id] = { id, parentId, children: [], text, nodeType: "text", collapsed: false, details: "", note: "", link: "", attributes: {} };
  };
  let destination = parent;
  if (!destination) {
    const scopeId = relationEdgeScope(state, link);
    const scope = state.nodes[scopeId];
    if (!scope) throw new ReifyEdgeError("missing-scope");
    destination = scope.children.find(id => state.nodes[id]?.nodeType === "folder" && state.nodes[id]?.attributes?.[REIFIED_EDGES_ATTRIBUTE] === "1");
    if (!destination) {
      const folder = create(ids.folder, scopeId, `${scope.text}のエッジ`);
      folder.nodeType = "folder";
      folder.attributes[REIFIED_EDGES_ATTRIBUTE] = "1";
      if (scopeId !== state.rootId) folder.edgeOutsideScope = true;
      destination = folder.id;
    }
  }
  const node = create(ids.node, destination, edgeDetailsTitle(link, state.nodes));
  node.details = link.attributes?.[LINK_DETAILS_ATTRIBUTE] ?? "";
  const attributes: Record<string, string> = { ...link.attributes, [REIFIED_NODE_ATTRIBUTE]: node.id };
  delete attributes[LINK_DETAILS_ATTRIBUTE];
  return { nodeId: node.id, nodes, link: { ...link, attributes,
    extensions: [...new Set([...(link.extensions ?? []), `${REIFIED_EXTENSION}@1`])].sort() } };
}

/** JA4: a reference inside the copied range follows the copy; an outside reference stays shared. */
export function remapReifiedAttributes<T>(attributes: Record<string, T> | undefined, ids: ReadonlyMap<string, string>): Record<string, T> | undefined {
  const target = attributes?.[REIFIED_NODE_ATTRIBUTE];
  const next = typeof target === "string" ? ids.get(target) : undefined;
  return attributes && next ? { ...attributes, [REIFIED_NODE_ATTRIBUTE]: next as T } : attributes;
}
