import type { SurfaceKind, SurfaceLayout } from "./types";

export const MCP_SURFACE_VIEWS = ["tree", "system", "scatter", "logic-chart", "timeline", "radial", "lane"] as const;

export function surfaceLayoutForKind(kind: SurfaceKind): SurfaceLayout {
  if (kind === "system") return "flow-lr";
  return kind === "mindmap" ? "tree" : kind;
}
