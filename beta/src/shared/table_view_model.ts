// The table component's rows and columns, built from a parent's children.
// Pure: the SVG view (browser/table_view.ts) and the direct painter (rendering/tabular_paint.ts) both read it.

export interface TableViewChild {
  id: string;
  text: string;
  details: string;
  attributes: Readonly<Record<string, string>>;
}

export interface TableViewParent {
  children: readonly string[];
}

export type TableViewNodeMap = Readonly<Record<string, TableViewChild | undefined>>;

export interface TableViewModel {
  children: readonly TableViewChild[];
  attributeColumns: readonly string[];
  includeDetails: boolean;
}

const TABLE_STATUS_CLASSES = new Set([
  "placeholder",
  "confirmed",
  "contested",
  "frozen",
  "active",
  "review",
]);

/** Resolve only the children named by the canonical parent-child edge list. */
export function directTableViewChildren(
  parent: TableViewParent,
  nodes: TableViewNodeMap,
): TableViewChild[] {
  return parent.children
    .map((childId) => Object.prototype.hasOwnProperty.call(nodes, childId) ? nodes[childId] : undefined)
    .filter((child): child is TableViewChild => Boolean(child));
}

/** Build metadata for a table without copying or mutating canonical child data. */
export function buildTableViewModel(children: readonly TableViewChild[]): TableViewModel {
  const attributeKeys = new Set<string>();
  for (const child of children) {
    for (const key of Object.keys(child.attributes)) {
      if (!key.startsWith("m3e:")) attributeKeys.add(key);
    }
  }

  return {
    children,
    attributeColumns: Array.from(attributeKeys).sort(),
    includeDetails: children.some((child) => Boolean(child.details)),
  };
}

export function normalizeTableStatus(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const status = raw.trim().toLowerCase();
  return TABLE_STATUS_CLASSES.has(status) ? status : null;
}


/** One cell: the child attribute under `key`, as text. */
export function childValue(child: TableViewChild, key: string): string {
  return child.attributes[key] ?? "";
}

/** Render the table body as escaped HTML; the caller owns placement and sizing. */
