import { activities, states, AGENT_ICON_EXTENSION_NAME, isContextRemaining } from "../shared/record_model/agent_icon";
import { canonicalTimeMs } from "../shared/record_model/extensions";

export const lineageColors = { parent: "#ff9d2e", child: "#9d7bff", both: "#3fd6a0" };
export type Lineage = keyof typeof lineageColors | "none";
export const contextColor = "#087e92";
export const warningColor = "#dc3a25";
export const activityMarks = {
  working: { glyph: "▶", color: "#087a53", label: "作業中" },
  waiting: { glyph: "Ⅱ", color: "#526079", label: "待機中" },
  ask: { glyph: "!", color: "#c63a20", label: "承認待ち" },
  question: { glyph: "?", color: "#235dcc", label: "質問" },
};
export const stateLabels = { running: "稼働中", finished: "完了", gone: "不在", retired: "引退" };

/** Same interpretation for paint, stacking, and the two detail views. */
export function agentAppearance(attributes: Record<string, unknown>) {
  const field = (name: string) => attributes[`${AGENT_ICON_EXTENSION_NAME}/${name}`];
  const text = (name: string) => {
    const value = field(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const state = states.find(s => s === field("state"));
  const activity = activities.find(a => a === field("activity"));
  const remaining = field("contextRemaining");
  const last = text("lastActive");
  return {
    state, activity,
    contextRemaining: isContextRemaining(remaining) ? remaining : undefined,
    provider: text("provider"), model: text("model"), role: text("role"), task: text("task"),
    lastActive: canonicalTimeMs(last) === undefined ? "" : last,
  };
}
