/** The component attribute the meeting card and the table share. Not a new node type. */
export const COMPONENT_ATTRIBUTE = "m3e:component";
export const LEGACY_TABLE_ATTRIBUTE = "m3e:view-type";

export interface TabularProps {
  density: "compact" | "regular";
  maxHeight: "small" | "medium" | "large";
}

export function componentKind(
  attributes: Record<string, string | undefined> | undefined,
  nodeType: string,
): "meeting-card" | "tabular" | null {
  const raw = attributes?.[COMPONENT_ATTRIBUTE];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { version?: unknown; kind?: unknown };
      if (parsed?.version === 1 && parsed.kind === "meeting-card") return "meeting-card";
      if (parsed?.version === 1 && parsed.kind === "tabular") return "tabular";
    } catch {
      return null;
    }
  }
  if (nodeType === "meeting-card") return "meeting-card";
  if ((attributes?.[LEGACY_TABLE_ATTRIBUTE] || "").trim() === "table") return "tabular";
  return null;
}

export function tabularProps(attributes: Record<string, string | undefined> | undefined): TabularProps {
  const raw = attributes?.[COMPONENT_ATTRIBUTE];
  let density: TabularProps["density"] = "regular";
  let maxHeight: TabularProps["maxHeight"] = "medium";
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { props?: { density?: unknown; maxHeight?: unknown } };
      if (parsed.props?.density === "compact") density = "compact";
      if (parsed.props?.maxHeight === "small" || parsed.props?.maxHeight === "large") maxHeight = parsed.props.maxHeight;
    } catch {
      /* The legacy table attribute has no props. */
    }
  }
  return { density, maxHeight };
}
