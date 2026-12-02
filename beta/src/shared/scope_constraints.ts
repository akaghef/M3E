export const FORBIDDEN_RELATION_TYPES = "m3e:forbid-descendant-relation-types";

export interface ConstraintEdge { parent: string; scope: string }
export interface ConstraintRelation { source: string; target: string; type?: string }
export interface ScopeConstraintView {
  node(id: string): { text: string; rule: unknown } | undefined;
  incoming(id: string): ConstraintEdge | undefined;
  scopeRoot(id: string): string | undefined;
  children(id: string): Iterable<string>;
  relations(id: string): Iterable<ConstraintRelation>;
}

function ruleTypes(raw: unknown): readonly string[] | null {
  if (raw === undefined) return [];
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length > 32 || new Set(parsed).size !== parsed.length ||
      parsed.some(type => typeof type !== "string" || type.length > 200 || !/^[A-Za-z][A-Za-z0-9_-]*:\S/.test(type))) return null;
    return parsed;
  } catch { return null; }
}

/** Validate the post-state for a declaration, a moved subtree, or a new/changed relation. */
export function scopeConstraintError(view: ScopeConstraintView, changed: {
  declarations: Iterable<string>; moved: Iterable<string>; relations: Iterable<ConstraintRelation>;
}): string | undefined {
  const ancestry = (node: string): Array<{ id: string; types: readonly string[] }> => {
    const incoming = view.incoming(node);
    if (!incoming) return [];
    const scope = incoming.scope;
    const rules: Array<{ id: string; types: readonly string[] }> = [];
    const seen = new Set([node]);
    for (let edge: ConstraintEdge | undefined = incoming; edge && edge.scope === scope; edge = view.incoming(edge.parent)) {
      const id = edge.parent;
      if (seen.has(id)) break;
      seen.add(id);
      if ((view.scopeRoot(id) ?? view.incoming(id)?.scope) !== scope) continue;
      const types = ruleTypes(view.node(id)?.rule);
      if (types?.length) rules.push({ id, types });
    }
    return rules;
  };
  const inspect = (node: string, type: string | undefined): string | undefined => {
    if (!type) return undefined;
    const rule = ancestry(node).find(item => item.types.includes(type));
    return rule ? `Scope constraint: “${view.node(rule.id)?.text || "Parent"}” forbids relation type ${type} on its descendants.` : undefined;
  };
  const inspectSubtree = (start: string, scope: string, includeStart: boolean): string | undefined => {
    const visit = includeStart ? [start] : [...view.children(start)];
    const seen = new Set<string>();
    for (let id = visit.pop(); id !== undefined; id = visit.pop()) {
      if (seen.has(id) || view.incoming(id)?.scope !== scope) continue;
      seen.add(id);
      for (const link of view.relations(id)) {
        const error = inspect(id, link.type);
        if (error) return error;
      }
      for (const child of view.children(id)) visit.push(child);
    }
    return undefined;
  };
  for (const id of changed.declarations) {
    const node = view.node(id);
    if (!node) continue;
    const types = ruleTypes(node.rule);
    if (!types) return "Scope constraint must list up to 32 distinct prefix-qualified relation types.";
    const scope = view.scopeRoot(id) ?? view.incoming(id)?.scope;
    if (!types.length || !scope) continue;
    const error = inspectSubtree(id, scope, false);
    if (error) return error;
  }
  for (const link of changed.relations) {
    const error = inspect(link.source, link.type) ?? inspect(link.target, link.type);
    if (error) return error;
  }
  for (const id of changed.moved) {
    const scope = view.incoming(id)?.scope;
    if (!scope || !ancestry(id).length) continue;
    const error = inspectSubtree(id, scope, true);
    if (error) return error;
  }
  return undefined;
}
