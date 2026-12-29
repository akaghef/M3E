import { AGENT_ICON_AVATAR_KEY, AGENT_ICON_EXTENSION_NAME, agentIconAttributes } from "../shared/record_model/agent_icon";
import { AGENT_ICON_COLORS } from "../shared/design_tokens";
import { activityMarks, agentAppearance, lineageColors } from "./agent_appearance";
import type { PaintCommand } from "./webgl_scene_tiles";
import { circlePath, fontCss, imageCommand, labelWidth, paintStyle, pathCommand, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";

export { AGENT_ICON_AVATAR_KEY, AGENT_ICON_EXTENSION_DEF, AGENT_ICON_EXTENSION_NAME } from "../shared/record_model/agent_icon";
export const AVATAR_URL_MAX_LENGTH = 256 * 1024;
const CIRCLE = 48;

// Both corner badges stay inside the fixed 48 px square.
function badge(cy: number, glyph: string, color: string, size: number, family: string): PaintCommand[] {
  const cx = 40, r = 7;
  return [
    pathCommand(circlePath(cx, cy, r), paintStyle({ fill: color, stroke: AGENT_ICON_COLORS.mark, width: 1.5 }),
      { x: cx - 8, y: cy - 8, width: 16, height: 16 }),
    textCommand(glyph, cx - labelWidth(glyph, size, 700) / 2, cy + size * 0.35, size,
      paintStyle({ fill: AGENT_ICON_COLORS.mark }), { font: fontCss(size, 700, false, family) }),
  ];
}

function contextArc(remaining: number): PaintCommand {
  // Leave the right quadrant clear for the activity and provider badges.
  const sweep = 1.5 * Math.PI * remaining / 100;
  const point = (angle: number) => `${24 + 22.5 * Math.cos(angle)} ${24 + 22.5 * Math.sin(angle)}`;
  const start = Math.PI / 4;
  const path = `M ${point(start)} A 22.5 22.5 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(start + sweep)}`;
  return pathCommand(path, paintStyle({ stroke: remaining < 20 ? AGENT_ICON_COLORS.contextLow : AGENT_ICON_COLORS.context, width: 3, cap: "butt" }),
    { x: 0, y: 0, width: CIRCLE, height: CIRCLE });
}

/**
 * Accept only an https URL or a data:image URL, and only within the size cap.
 * Markup characters that `new URL` leaves in data URLs are percent-encoded.
 */
export function sanitizeAgentIconAvatar(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (!value || value.length > AVATAR_URL_MAX_LENGTH) return undefined;
  if (/[\u0000-\u001F\u007F]/.test(value)) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const href = url.href.replace(/[<>"']/g, (ch) => encodeURIComponent(ch));
  if (href.length > AVATAR_URL_MAX_LENGTH || /[\u0000-\u001F\u007F]/.test(href)) return undefined;
  if (url.protocol === "https:") return url.hostname ? href : undefined;
  if (url.protocol === "data:" && href.startsWith("data:image/")) return href;
  return undefined;
}

const painter: NodePainter = {
  key: AGENT_ICON_EXTENSION_NAME,
  attributes: agentIconAttributes,
  layout: "own",
  connection(): { kind: "circle"; cx: number; cy: number; r: number } {
    return { kind: "circle", cx: CIRCLE / 2, cy: CIRCLE / 2, r: CIRCLE / 2 };
  },
  measure(input: NodePaintInput) {
    const label = input.text || "";
    const textWidth = label ? labelWidth(label, input.fontSize || 16) : 0;
    return { w: CIRCLE + (textWidth ? 10 + textWidth : 0), h: Math.max(CIRCLE, (input.fontSize || 16) * 1.4) };
  },
  draw(input: NodePaintInput): PaintCommand[] {
    const avatar = sanitizeAgentIconAvatar(input.attributes[AGENT_ICON_AVATAR_KEY]);
    const { state, activity, provider, contextRemaining } = agentAppearance(input.attributes);
    const lineage = input.derived?.lineage;
    const ring = lineage && lineage !== "none" ? lineageColors[lineage] : input.theme.accent;
    const opacity = state === "gone" || state === "retired" ? 0.45 : 1;
    const inset = contextRemaining ? 4 : 0;
    const commands: PaintCommand[] = [
      pathCommand(circlePath(CIRCLE / 2, CIRCLE / 2, CIRCLE / 2 - 1.5 - inset), paintStyle({
        fill: input.theme.accentSoft,
        stroke: ring, opacity,
        width: 3,
      }), { x: 0, y: 0, width: CIRCLE, height: CIRCLE }, { editorBody: true }),
    ];
    if (avatar) {
      const pad = inset + 3;
      const image = imageCommand(avatar, pad, pad, CIRCLE - 2 * pad, CIRCLE - 2 * pad, "circle");
      image.style.opacity = opacity;
      commands.push(image);
    }
    if (contextRemaining) commands.push(contextArc(contextRemaining));
    if (activity && (!state || state === "running")) {
      const { glyph, color } = activityMarks[activity];
      commands.push(...badge(8, glyph, color, activity === "working" || activity === "waiting" ? 9 : 11, input.theme.fontFamily));
    }
    if (provider) {
      const initial = Array.from(provider.toUpperCase())[0]!;
      commands.push(...badge(40, initial, AGENT_ICON_COLORS.providers[provider.toLowerCase()] ?? AGENT_ICON_COLORS.otherProvider, 9, input.theme.fontFamily));
    }
    if (input.text) {
      const fontSize = input.fontSize || 16;
      const fill = input.selected ? input.theme.accentInk : (input.attributes["m3e:color"] || input.theme.ink);
      commands.push(textCommand(input.text, CIRCLE + 10, CIRCLE / 2 + fontSize * 0.35 + (input.derived?.labelOffsetY ?? 0), fontSize, paintStyle({ fill }), {
        font: fontCss(fontSize, input.selected ? 600 : 450, false, input.theme.fontFamily),
        decoration: input.primary && !input.isRoot ? "underline" : "none",
        editorBody: true,
      }));
    }
    return commands;
  },
};

registerNodePainter(painter);
