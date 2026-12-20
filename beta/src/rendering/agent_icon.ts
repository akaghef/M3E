import type { ExtensionDefRecord } from "../shared/record_model/types";
import type { PaintCommand } from "./webgl_scene_tiles";
import { circlePath, fontCss, imageCommand, labelWidth, paintStyle, pathCommand, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";

export const AGENT_ICON_EXTENSION_NAME = "m3e:nodeType:agent-icon";
export const AGENT_ICON_AVATAR_KEY = "m3e:nodeType:agent-icon/avatar";
export const AVATAR_URL_MAX_LENGTH = 256 * 1024;
const CIRCLE = 48;

/** Declared extension. The client does not insert this record into a user's map. */
export const AGENT_ICON_EXTENSION_DEF: ExtensionDefRecord = {
  kind: "extensionDef",
  name: AGENT_ICON_EXTENSION_NAME,
  version: 1,
  target: "node",
  label: "Agent icon",
  description: "A circular avatar and a label beside it.",
  fields: [{ name: "avatar", type: "string", required: false }],
  render: { attributes: [AGENT_ICON_AVATAR_KEY], size: "fixed" },
  rev: 1,
};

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
  attributes: [AGENT_ICON_AVATAR_KEY],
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
    const ring = input.relationEndpoint ? input.theme.accent : input.theme.accent;
    const commands: PaintCommand[] = [
      pathCommand(circlePath(CIRCLE / 2, CIRCLE / 2, CIRCLE / 2 - 1.5), paintStyle({
        fill: input.theme.accentSoft,
        stroke: ring,
        width: 3,
      }), { x: 0, y: 0, width: CIRCLE, height: CIRCLE }, { editorBody: true }),
    ];
    if (avatar) commands.push(imageCommand(avatar, 3, 3, CIRCLE - 6, CIRCLE - 6, "circle"));
    if (input.text) {
      const fontSize = input.fontSize || 16;
      const fill = input.selected ? "#6f39ff" : (input.attributes["m3e:color"] || input.theme.label);
      commands.push(textCommand(input.text, CIRCLE + 10, CIRCLE / 2 + fontSize * 0.35, fontSize, paintStyle({ fill }), {
        font: fontCss(fontSize, input.selected ? 600 : 450, false, input.theme.fontFamily),
        decoration: input.primary && !input.isRoot ? "underline" : "none",
        editorBody: true,
      }));
    }
    return commands;
  },
};

registerNodePainter(painter);
