/** Read-only details projection. An alias reads its loaded, non-broken entity, never its own copy. */
export interface DetailsPreviewNode {
  text: string;
  details?: string;
  nodeType?: string;
  targetNodeId?: string;
  isBroken?: boolean;
  attributes?: Record<string, string>;
}

export function resolveNodeDetailsPreview(
  node: DetailsPreviewNode | null | undefined,
  nodes: Readonly<Record<string, DetailsPreviewNode>>,
): { title: string; body: string } | null {
  const entity = node?.nodeType === "alias"
    ? (!node.isBroken && node.targetNodeId ? nodes[node.targetNodeId] : undefined)
    : node;
  if (!entity || entity.nodeType === "alias" || !entity.details?.trim()) return null;
  // The local filesystem projection writes operational metadata into details, not authored Markdown.
  if (entity.attributes?.["m3e:source-kind"] === "local-fs") return null;
  return { title: entity.text, body: entity.details };
}
