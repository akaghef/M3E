import type { AgentCardData, AgentCardSprite } from "../shared/agent_node";

/** Table drawn under a node. The parent keeps its own painter. */
export interface TablePaintRow {
  id: string;
  text: string;
  details: string;
  attributes: Record<string, string>;
}

export interface TablePaintModel {
  density: "compact" | "regular";
  maxHeight: "small" | "medium" | "large";
  columns: string[];
  includeDetails: boolean;
  rows: TablePaintRow[];
  /** Top-left of the table in the parent painter's box. The table sits below the node. */
  localX: number;
  localY: number;
}

/**
 * Card fields supplied by collect. `network` selects the NETWORK card geometry.
 * `displayAt` is an epoch timestamp for the age label. `frameTime` is
 * `performance.now()` and drives the sprite frame only.
 */
export interface AgentPaintPayload {
  card: AgentCardData;
  sprite?: AgentCardSprite;
  displayAt: string | number;
  frameTime: number;
  zoom: number;
  network: boolean;
}

/** Child boxes already in the folder painter's local coordinates. */
export interface FolderPreviewChild {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  scope?: boolean;
}

export interface FolderPreviewLink {
  source: string;
  target: string;
  label?: string;
}

export interface FolderPreviewPayload {
  children: FolderPreviewChild[];
  links: FolderPreviewLink[];
}
