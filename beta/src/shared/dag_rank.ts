// Rank of a dependency DAG. Constraint edges only. The result is derived and is not stored.

import type { LinkDirection } from "./types";

export interface DagRankInput {
  nodeIds: string[];
  links: Array<{ id: string; sourceNodeId: string; targetNodeId: string; direction?: LinkDirection }>;
}

export interface DagRankResult {
  rank: Map<string, number>;
  maxRank: number;
  cyclicLinkIds: Set<string>;
  successorCount: Pick<Map<string, number>, "get">;
  role: Map<string, "source" | "sink" | "middle">;
}

interface Constraint {
  id: string;
  from: number;
  to: number;
}

export function computeDagRank(input: DagRankInput): DagRankResult {
  const ids = [...new Set(input.nodeIds)];
  const index = new Map(ids.map((id, position) => [id, position]));
  const constraints: Constraint[] = [];
  for (const link of input.links) {
    const ends = constraintEnds(link, index);
    if (ends) constraints.push({ id: link.id, from: ends.from, to: ends.to });
  }
  const adjacent = ids.map(() => [] as number[]);
  const incoming = new Array<number>(ids.length).fill(0);
  const outgoing = new Array<number>(ids.length).fill(0);
  for (const edge of constraints) {
    adjacent[edge.from]!.push(edge.to);
    outgoing[edge.from] = (outgoing[edge.from] ?? 0) + 1;
    incoming[edge.to] = (incoming[edge.to] ?? 0) + 1;
  }
  const component = stronglyConnected(adjacent);
  const componentCount = component.reduce((max, value) => Math.max(max, value + 1), 0);
  const members = Array.from({ length: componentCount }, () => [] as number[]);
  component.forEach((value, node) => members[value]!.push(node));
  const condensed = Array.from({ length: componentCount }, () => new Set<number>());
  const cyclicLinkIds = new Set<string>();
  for (const edge of constraints) {
    const from = component[edge.from]!;
    const to = component[edge.to]!;
    if (from === to) cyclicLinkIds.add(edge.id);
    else condensed[from]!.add(to);
  }
  const rankOf = longestPathRank(condensed);
  const rank = new Map<string, number>();
  // Reachability is only needed for a selected item. Do not materialise a transitive closure.
  const successorCount = {
    get(id: string) {
      const node = index.get(id);
      if (node === undefined) return;
      const queue = [component[node]],
        seen = new Set(queue);
      let size = 0;
      for (const part of queue)
        for (const next of condensed[part]) {
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
            size += members[next].length;
          }
        }
      return size;
    },
  };
  const role = new Map<string, "source" | "sink" | "middle">();
  ids.forEach((id, node) => {
    rank.set(id, rankOf[component[node]!] ?? 0);
    const inn = incoming[node] ?? 0;
    const out = outgoing[node] ?? 0;
    role.set(id, inn === 0 ? "source" : out === 0 ? "sink" : "middle");
  });
  return { rank, maxRank: rankOf.reduce((max, value) => Math.max(max, value), 0), cyclicLinkIds, successorCount, role };
}

function constraintEnds(
  link: DagRankInput["links"][number],
  index: Map<string, number>,
): { from: number; to: number } | undefined {
  const source = index.get(link.sourceNodeId);
  const target = index.get(link.targetNodeId);
  if (source === undefined || target === undefined) return undefined;
  if (link.direction === "forward") return { from: source, to: target };
  if (link.direction === "backward") return { from: target, to: source };
  return undefined;
}

function stronglyConnected(adjacent: number[][]): number[] {
  // Iterative Kosaraju. A long dependency chain must not consume the JS call stack.
  const reverse = adjacent.map(() => [] as number[]);
  adjacent.forEach((list, a) => {
    for (const b of list) reverse[b].push(a);
  });
  const seen = new Uint8Array(adjacent.length);
  const order: number[] = [];
  for (let start = 0; start < adjacent.length; start++) {
    if (seen[start]) continue;
    const stack = [{ v: start, i: 0 }];
    seen[start] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const next = adjacent[top.v][top.i++];
      if (next === undefined) {
        order.push(top.v);
        stack.pop();
      } else if (!seen[next]) {
        seen[next] = 1;
        stack.push({ v: next, i: 0 });
      }
    }
  }
  const parts = adjacent.map(() => -1);
  let part = 0;
  for (const start of order.reverse()) {
    if (parts[start] >= 0) continue;
    const queue = [start];
    parts[start] = part;
    for (const id of queue)
      for (const next of reverse[id]) {
        if (parts[next] === -1) {
          parts[next] = part;
          queue.push(next);
        }
      }
    part++;
  }
  return parts;
}

function longestPathRank(condensed: Set<number>[]): number[] {
  const count = condensed.length;
  const indegree = new Array<number>(count).fill(0);
  for (const edges of condensed) for (const next of edges) indegree[next] = (indegree[next] ?? 0) + 1;
  const ready = indegree.flatMap((value, node) => (value === 0 ? [node] : []));
  const rank = new Array<number>(count).fill(0);
  for (let cursor = 0; cursor < ready.length; cursor++) {
    const node = ready[cursor]!;
    for (const next of condensed[node]!) {
      rank[next] = Math.max(rank[next] ?? 0, (rank[node] ?? 0) + 1);
      indegree[next] = (indegree[next] ?? 1) - 1;
      if (indegree[next] === 0) ready.push(next);
    }
  }
  return rank;
}

/** Parents precede children in the Viewer traversal. Fold each interval only after ranking. */
export function rankTargets(
  nodes: Array<{ id: string; parentId?: string; w: number }>,
  rank: ReadonlyMap<string, number>,
  collapsed: ReadonlySet<string>,
): Map<string, number> {
  const span = new Map<string, [number, number]>();
  let spacing = 180;
  for (const n of nodes) {
    const r = rank.get(n.id) ?? 0;
    span.set(n.id, [r, r]);
    spacing = Math.max(spacing, n.w + 60);
  }
  const x = new Map<string, number>();
  for (let i = nodes.length - 1; i >= 0; --i) {
    const { id, parentId } = nodes[i];
    const [lo, hi] = span.get(id)!;
    x.set(id, 100 + spacing * (collapsed.has(id) ? (lo + hi) / 2 : (rank.get(id) ?? 0)));
    const parent = parentId && span.get(parentId);
    if (parent) {
      parent[0] = Math.min(parent[0], lo);
      parent[1] = Math.max(parent[1], hi);
    }
  }
  return x;
}
