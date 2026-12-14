import type { OrrerySnapshot } from "./orrery_seam_interface";

/** A parent must be unambiguous. Keep the rest of the forest when a provider reports a cycle. */
export function mapAgentLineage(snapshot: OrrerySnapshot, boundIds: Iterable<string>): Map<string, string | null> {
  const parents = new Map<string, string | null>();
  function link(child: string, parent: string): void {
    const previous = parents.get(child);
    parents.set(child, previous === undefined || previous === parent ? parent : null);
  }
  for (const actor of snapshot.actors) if (actor.parentActorId) link(actor.id, actor.parentActorId);
  for (const relation of snapshot.relations) {
    if (relation.type === "spawn") link(relation.targetActorId, relation.sourceActorId);
  }

  const checked = new Set<string>();
  for (const child of parents.keys()) {
    const path = new Set<string>();
    let id: string | null = child;
    while (id !== null && !checked.has(id) && !path.has(id)) {
      path.add(id);
      id = parents.get(id) ?? null;
    }
    if (id !== null && path.has(id)) {
      let cycleMember = false;
      for (const item of path) {
        if (item === id) cycleMember = true;
        if (cycleMember) parents.set(item, null);
      }
    }
    for (const item of path) checked.add(item);
  }

  const children = new Map<string, string[]>();
  for (const [child, parent] of parents) {
    if (parent === null) continue;
    const siblings = children.get(parent) ?? [];
    siblings.push(child);
    children.set(parent, siblings);
  }
  // A map participant brings its own descendants and the path to its ancestors.
  // An ancestor outside this map must not pull in other projects' sibling branches.
  const anchors = [...boundIds];
  const included = new Map<string, string | null>();
  const pending = [...anchors];
  while (pending.length) {
    const id = pending.pop()!;
    if (included.has(id)) continue;
    included.set(id, parents.get(id) ?? null);
    for (const child of children.get(id) ?? []) pending.push(child);
  }
  for (const anchor of anchors) {
    let id = parents.get(anchor);
    while (id && !included.has(id)) {
      included.set(id, parents.get(id) ?? null);
      id = parents.get(id);
    }
  }
  // The runtime retains disappeared actors. Keep their last known place only when
  // they are bound on this map or lead to a participant still being observed.
  const visible = new Map<string, string | null>();
  const observed = new Set(snapshot.actors.filter(actor => actor.observationState === "observed").map(actor => actor.id));
  for (const id of anchors) observed.add(id);
  for (const item of included.keys()) {
    if (!observed.has(item)) continue;
    let id: string | null = item;
    while (id !== null && !visible.has(id)) {
      const parent: string | null = included.get(id) ?? null;
      visible.set(id, parent);
      id = parent;
    }
  }
  return visible;
}
