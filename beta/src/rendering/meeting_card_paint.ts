import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerContentPainter, registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { componentKind } from "./component_kind";

export const MEETING_CARD_SIZE = { w: 356, h: 200 };

const PILL_COLORS: Record<string, { fill: string; color: string }> = {
  "判断": { fill: "#edf0ff", color: "#5269ba" },
  "相談": { fill: "#eef6fc", color: "#427ba1" },
  "保留": { fill: "#fff3df", color: "#925d19" },
  "未決": { fill: "#fff0ed", color: "#a34e40" },
  "要確認": { fill: "#fff0ed", color: "#a34e40" },
  "決定候補": { fill: "#eaf5f1", color: "#187664" },
};

function field(input: NodePaintInput, key: string): string {
  return (input.attributes[key] || "").trim();
}

function wrap(text: string, maxWidth: number, fontSize: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const source of (text || "").split(/\n/)) {
    let line = "";
    let width = 0;
    for (const char of source) {
      const charWidth = Math.max(1, labelWidth(char, fontSize));
      if (line && width + charWidth > maxWidth) {
        lines.push(line);
        line = "";
        width = 0;
      }
      line += char;
      width += charWidth;
    }
    lines.push(line);
  }
  const visible = lines.filter((line, index) => line.length > 0 || index === 0).slice(0, maxLines);
  if (lines.length > visible.length && visible.length) visible[visible.length - 1] = `${visible[visible.length - 1]!.slice(0, -1)}…`;
  return visible.length ? visible : [""];
}

function pill(text: string, x: number, y: number, family: string): { commands: PaintCommand[]; width: number } {
  const fontSize = 12;
  const width = Math.ceil(labelWidth(text, fontSize) + 14);
  const colors = PILL_COLORS[text] || { fill: "#eff1f5", color: "#546378" };
  const path = roundRectPath(x, y, width, 18, 5);
  return {
    width,
    commands: [
      pathCommand(path, paintStyle({ fill: colors.fill, stroke: "none" }), { x, y, width, height: 18 }),
      textCommand(text, x + 7, y + 13, fontSize, paintStyle({ fill: colors.color }), {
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
      fill: "#ffffff",
      stroke: input.selected ? "#5473c4" : "#cbd4e2",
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
    commands.push(textCommand(area, cursor, 25, 12, paintStyle({ fill: "#67758a" }), {
      font: fontCss(12, 450, false, family),
    }));
  }
  if (priority) {
    const priorityWidth = labelWidth(priority, 12);
    commands.push(textCommand(priority, width - 16 - priorityWidth, 25, 12, paintStyle({ fill: "#67758a" }), {
      font: fontCss(12, 450, false, family),
    }));
  }
  const title = wrap(input.text || "(empty)", width - 32, 16, 2);
  title.forEach((line, index) => {
    commands.push(textCommand(line, 16, 51 + index * 22, 16, paintStyle({ fill: "#172340" }), {
      font: fontCss(16, 650, false, family),
    }));
  });
  const summary = field(input, "m3e:meeting-summary") || input.body;
  wrap(summary, width - 32, 13, 3).forEach((line, index) => {
    commands.push(textCommand(line, 16, 51 + title.length * 22 + 8 + index * 19, 13, paintStyle({ fill: "#52627a" }), {
      font: fontCss(13, 450, false, family),
    }));
  });
  const footer = [field(input, "m3e:meeting-owner"), field(input, "m3e:meeting-due"), field(input, "m3e:meeting-source")]
    .filter(Boolean).join(" · ");
  const footerY = height - 16;
  commands.push(pathCommand(`M 16 ${footerY - 16} H ${width - 16}`, paintStyle({
    fill: "none", stroke: "#e4e9ef", width: 1,
  }), { x: 16, y: footerY - 17, width: width - 32, height: 2 }));
  if (footer) {
    commands.push(textCommand(footer, 16, footerY, 11, paintStyle({ fill: "#5b6a82" }), {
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
