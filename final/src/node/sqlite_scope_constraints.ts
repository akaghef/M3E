import type { RecordChange } from "../shared/map_changes";
import { edgeScopeRootOf, isScopeRootNode } from "../shared/scope_plane";
import { FORBIDDEN_RELATION_TYPES, scopeConstraintError, type ConstraintRelation } from "../shared/scope_constraints";
import type { AppState } from "../shared/types";

export function sqliteScopeConstraint(state: AppState, before: Partial<AppState>, changes: readonly RecordChange[]): string | undefined {
  if (!state.nodes) return undefined;
  const declarations = new Set<string>(), moved = new Set<string>();
  const relations: ConstraintRelation[] = [];
  for (const change of changes) {
    const id = change.key[0];
    if (change.kind === "attribute" && id === "node" && change.key[2] === FORBIDDEN_RELATION_TYPES) declarations.add(change.key[1]);
    if (change.kind === "node" && state.nodes[id]?.attributes?.[FORBIDDEN_RELATION_TYPES] !== before.nodes?.[id]?.attributes?.[FORBIDDEN_RELATION_TYPES]) declarations.add(id);
    if (change.kind === "edge" || (change.kind === "node" && state.nodes[id]?.nodeType !== before.nodes?.[id]?.nodeType)) moved.add(id);
    if (change.kind !== "graph-link") continue;
    const link = state.links?.[id], prior = before.links?.[id];
    if (link && (!prior || prior.relationType !== link.relationType || prior.sourceNodeId !== link.sourceNodeId || prior.targetNodeId !== link.targetNodeId)) {
      relations.push({ source: link.sourceNodeId, target: link.targetNodeId, type: link.relationType });
    }
  }
  if (!declarations.size && !moved.size && !relations.length) return undefined;
  const incident = new Map<string, ConstraintRelation[]>();
  let indexed = false;
  return scopeConstraintError({
    node(id) {
      const node = state.nodes[id];
      return node && { text: node.text, rule: node.attributes?.[FORBIDDEN_RELATION_TYPES] };
    },
    incoming(id) {
      const parent = state.nodes[id]?.parentId;
      return parent ? { parent, scope: edgeScopeRootOf(state.nodes, state.rootId, id) } : undefined;
    },
    scopeRoot: id => isScopeRootNode(state.rootId, state.nodes[id]) ? id : undefined,
    children: id => state.nodes[id]?.children ?? [],
    relations(id) {
      if (!indexed) {
        for (const link of Object.values(state.links ?? {})) {
          const rel = { source: link.sourceNodeId, target: link.targetNodeId, type: link.relationType };
          for (const endpoint of [rel.source, rel.target]) {
            const list = incident.get(endpoint) ?? [];
            list.push(rel);
            incident.set(endpoint, list);
          }
        }
        indexed = true;
      }
      return incident.get(id) ?? [];
    },
  }, { declarations, moved, relations });
}
