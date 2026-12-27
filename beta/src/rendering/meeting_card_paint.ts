import type { PaintCommand } from "./webgl_scene_tiles";
import type { StateName } from "../shared/design_tokens";
import { fontCss, labelWidth, PAPER_THEME, paintStyle, pathCommand, roundRectPath, textCommand, wrapText } from "./paint_factory";
import { registerContentPainter, registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { componentKind } from "./component_kind";

export const MEETING_CARD_SIZE = { w: 356, h: 200 };

// The card is paper, so its colours are those of `.meeting-card.paper` in viewer.css.
const THEME = PAPER_THEME;
const PILL_STATE: Record<string, StateName> = {
  "判断": "normal", "相談": "normal", "保留": "stalled", "未決": "awaiting", "要確認": "awaiting", "決定候補": "done",
};

function field(input: NodePaintInput, key: string): string {
  return (input.attributes[key] || "").trim();
}

function pill(text: string, x: number, y: number, family: string): { commands: PaintCommand[]; width: number } {
  const fontSize = 12;
  const width = Math.ceil(labelWidth(text, fontSize) + 14);
  const state = PILL_STATE[text];
  const colors = state ? THEME.states[state] : { soft: THEME.tint, ink: THEME.inkSoft };
  const path = roundRectPath(x, y, width, 18, 5);
  return {
    width,
    commands: [
      pathCommand(path, paintStyle({ fill: colors.soft, stroke: "none" }), { x, y, width, height: 18 }),
      textCommand(text, x + 7, y + 13, fontSize, paintStyle({ fill: colors.ink }), {
        font: fontCss(fontSize, 650, false, family),
      }),
    ],
  };
}

function drawMeeting(input: NodePaintInput): PaintCommand[] {
  const width = input.width || MEETING_CARD_SIZE.w;
  const height = input.height || MEETING_CARD_SIZE.h;
  const family = input.theme.fontFamily;
  const commands: PaintCommand[] = [
    pathCommand(roundRectPath(0, 0, width, height, 12), paintStyle({
      fill: THEME.surface,
      stroke: input.selected ? THEME.accent : THEME.rule,
      width: input.selected ? 2 : 1,
    }), { x: 0, y: 0, width, height }),
  ];
  let cursor = 16;
  for (const value of [field(input, "m3e:meeting-kind"), field(input, "m3e:meeting-status")]) {
    if (!value) continue;
    const drawn = pill(value, cursor, 12, family);
    commands.push(...drawn.commands);
    cursor += drawn.width + 6;
  }
  const area = field(input, "m3e:meeting-area");
  const priority = field(input, "m3e:meeting-priority");
  if (area) {
    commands.push(textCommand(area, cursor, 25, 12, paintStyle({ fill: THEME.muted }), {
      font: fontCss(12, 450, false, family),
    }));
  }
  if (priority) {
    const priorityWidth = labelWidth(priority, 12);
    commands.push(textCommand(priority, width - 16 - priorityWidth, 25, 12, paintStyle({ fill: THEME.muted }), {
      font: fontCss(12, 450, false, family),
    }));
  }
  const title = wrapText(input.text || "(empty)", width - 32, 16, 2);
  title.forEach((line, index) => {
    commands.push(textCommand(line, 16, 51 + index * 22, 16, paintStyle({ fill: THEME.ink }), {
      font: fontCss(16, 650, false, family),
    }));
  });
  const summary = field(input, "m3e:meeting-summary") || input.body;
  wrapText(summary, width - 32, 13, 3).forEach((line, index) => {
    commands.push(textCommand(line, 16, 51 + title.length * 22 + 8 + index * 19, 13, paintStyle({ fill: THEME.muted }), {
      font: fontCss(13, 450, false, family),
    }));
  });
  const footer = [field(input, "m3e:meeting-owner"), field(input, "m3e:meeting-due"), field(input, "m3e:meeting-source")]
    .filter(Boolean).join(" · ");
  const footerY = height - 16;
  commands.push(pathCommand(`M 16 ${footerY - 16} H ${width - 16}`, paintStyle({
    fill: "none", stroke: THEME.rule, width: 1,
  }), { x: 16, y: footerY - 17, width: width - 32, height: 2 }));
  if (footer) {
    commands.push(textCommand(footer, 16, footerY, 11, paintStyle({ fill: THEME.muted }), {
      font: fontCss(11, 450, false, family),
    }));
  }
  return commands;
}

const meetingPainter: NodePainter = {
  key: "meeting-card",
  attributes: [
    "m3e:component", "m3e:meeting-kind", "m3e:meeting-status", "m3e:meeting-area",
    "m3e:meeting-priority", "m3e:meeting-summary", "m3e:meeting-owner", "m3e:meeting-due", "m3e:meeting-source",
  ],
  layout: "own",
  select: (input) => componentKind(input.attributes, input.nodeType) === "meeting-card",
  measure: () => MEETING_CARD_SIZE,
  draw: drawMeeting,
};

registerNodePainter(meetingPainter);
registerContentPainter(meetingPainter);
