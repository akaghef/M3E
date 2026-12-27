import { AGENT_ICON_COLORS } from "../shared/design_tokens";
import { activities, states, AGENT_ICON_EXTENSION_NAME, isContextRemaining } from "../shared/record_model/agent_icon";
import { canonicalTimeMs } from "../shared/record_model/extensions";

export const lineageColors = AGENT_ICON_COLORS.lineage;
export type Lineage = keyof typeof lineageColors | "none";
const mark = AGENT_ICON_COLORS.activity;
export const activityMarks = {
  working: { glyph: "▶", color: mark.working, label: "作業中" },
  waiting: { glyph: "Ⅱ", color: mark.waiting, label: "待機中" },
  ask: { glyph: "!", color: mark.ask, label: "承認待ち" },
  question: { glyph: "?", color: mark.question, label: "質問" },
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
