import type { DirectEdge, DirectNode, DirectSceneRequest } from "./direct_types";

/** Only rendered endpoints participate. A parent group by itself is not a line. */
export class DirectSelection {
  readonly nodes: Map<string, DirectNode>;
  private readonly incident = new Map<string, DirectEdge[]>();
  private readonly neighbours = new Map<string, Set<string>>();
  private primary = "";
  private preview: string | null = null;

  constructor(private request: DirectSceneRequest, private emphasis: boolean) {
    this.nodes = new Map(request.nodes.map(node => [node.id, node]));
    if (!emphasis) return;
    const connect = (a: string, b: string, edge?: DirectEdge) => {
      if (a === b || !this.nodes.has(a) || !this.nodes.has(b)) return;
      const ids = this.neighbours.get(a) ?? new Set<string>();
      ids.add(b);
      this.neighbours.set(a, ids);
      if (edge) {
        const edges = this.incident.get(a) ?? [];
        edges.push(edge);
        this.incident.set(a, edges);
      }
    };
    for (const edge of request.edges) {
      if (edge.visible === false || edge.opacity === 0) continue;
      connect(edge.sourceNodeId, edge.targetNodeId, edge);
      connect(edge.targetNodeId, edge.sourceNodeId, edge);
    }
    const guide = request.guide;
    if (guide?.parentNodeId && guide.childNodeId) {
      connect(guide.parentNodeId, guide.childNodeId);
      connect(guide.childNodeId, guide.parentNodeId);
    }
  }

  candidates(id: string): Iterable<DirectNode> {
    if (!this.emphasis) return this.nodes.values();
    return Array.from(this.neighbours.get(id) ?? [], other => this.nodes.get(other)!);
  }

  update(primary: string, preview: string | null, changed: Set<string>): Set<DirectEdge> {
    const edges = new Set<DirectEdge>();
    if (primary !== this.primary) {
      for (const id of [this.primary, primary]) {
        for (const other of this.neighbours.get(id) ?? []) {
          this.nodes.get(other)!.neighbour = id === primary;
          changed.add(other);
        }
        for (const edge of this.incident.get(id) ?? []) {
          edge.emphasized = id === primary;
          edges.add(edge);
        }
      }
      this.primary = primary;
      const guide = this.request.guide;
      if (guide) guide.emphasized = this.emphasis && (guide.parentNodeId === primary || guide.childNodeId === primary);
    }
    if (preview !== this.preview) {
      for (const id of [this.preview, preview]) {
        if (!id || !this.nodes.has(id)) continue;
        this.nodes.get(id)!.navigationTarget = id === preview;
        changed.add(id);
      }
      this.preview = preview;
    }
    return edges;
  }
}
