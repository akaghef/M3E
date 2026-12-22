import { nodeDrawConfidenceColor, normalizeNodeDrawStyle } from "../shared/node_draw_port";
import type { PaintCommand } from "./webgl_scene_tiles";
import {
  circlePath, diamondPath, fontCss, imageCommand, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand,
} from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import { folderPreviewCommands } from "./folder_preview_paint";
import { sanitizeAgentIconAvatar } from "./agent_icon";
import { paintLatexAt } from "./latex_paint";

const STATUS_COLORS: Record<string, string> = {
  placeholder: "#999999",
  confirmed: "#2d8c4e",
  contested: "#d94040",
  frozen: "#4a7fb5",
  active: "#e89b1a",
  review: "#9b59b6",
};

function linesOf(input: NodePaintInput): string[] {
  const lines = input.labelLines.length ? input.labelLines : [input.text || ""];
  return lines.length ? lines : [""];
}

function labelCommands(input: NodePaintInput, x: number, center: boolean, italic = false): PaintCommand[] {
  const lines = linesOf(input);
  const fontSize = input.fontSize;
  const weight = input.isRoot ? 500 : input.selected ? 600 : 450;
  const fill = input.attributes["m3e:color"] || (!input.isRoot && input.selected ? "#6f39ff" : input.theme.label);
  const lineHeight = Math.ceil(fontSize * 1.2);
  const block = (lines.length - 1) * lineHeight;
  const first = input.height / 2 - block / 2 + fontSize * 0.35;
  return lines.map((line, index) => {
    const width = labelWidth(line, fontSize);
    const left = center ? x + (input.width - width) / 2 : x;
    return textCommand(line, left, first + index * lineHeight, fontSize, paintStyle({ fill, stroke: "none" }), {
      font: fontCss(fontSize, weight, italic, input.theme.fontFamily),
      decoration: input.primary && !input.isRoot ? "underline" : "none",
      editorBody: true,
    });
  });
}

function styleOf(input: NodePaintInput) {
  return normalizeNodeDrawStyle({
    legacy: input.attributes,
    certainty: undefined,
  });
}

function statusCommands(input: NodePaintInput): PaintCommand[] {
  const status = styleOf(input).status;
  if (!status) return [];
  const color = STATUS_COLORS[status] || input.theme.accent;
  const width = Math.max(52, status.length * 8 + 16);
  const path = roundRectPath(0, -16, width, 22, 11);
  return [
    pathCommand(path, paintStyle({ fill: color, stroke: "none" }), { x: 0, y: -16, width, height: 22 }, { editorBody: true }),
    textCommand(status, 8, 0, 12, paintStyle({ fill: "#ffffff" }), {
      font: fontCss(12, 700, false, input.theme.fontFamily),
      editorBody: true,
    }),
  ];
}

function confidenceCommand(input: NodePaintInput): PaintCommand[] {
  const raw = input.attributes["m3e:certainty"];
  const certainty = raw === undefined ? undefined : Number(raw);
  if (certainty === undefined || !Number.isFinite(certainty) || certainty < 0) return [];
  const color = nodeDrawConfidenceColor(Math.max(0, Math.min(100, certainty)) / 100);
  const width = Math.max(4, input.width * (certainty / 100));
  return [pathCommand(
    `M 0 ${input.height - 3} H ${width}`,
    paintStyle({ fill: "none", stroke: color, width: 3 }),
    { x: 0, y: input.height - 6, width, height: 6 },
    { editorBody: true },
  )];
}

function shapePath(input: NodePaintInput, rx: number): string {
  const shape = input.attributes["m3e:shape"];
  if (shape === "diamond") return diamondPath(0, 0, input.width, input.height);
  if (shape === "rect") return roundRectPath(0, 0, input.width, input.height, 2);
  if (shape === "pill") return roundRectPath(0, 0, input.width, input.height, 999);
  return roundRectPath(0, 0, input.width, input.height, rx);
}

function boxCommand(input: NodePaintInput, fill: string, stroke: string, width: number, rx: number): PaintCommand {
  const path = shapePath(input, rx);
  const selected = input.selected && !input.attributes["m3e:bg"];
  return pathCommand(path, paintStyle({
    fill: input.attributes["m3e:bg"] || (selected ? input.theme.accentSoft : fill),
    stroke: input.relationEndpoint ? input.theme.accent : (input.attributes["m3e:border"] || (input.selected ? input.theme.accent : stroke)),
    width: input.relationEndpoint ? 3 : input.selected ? (input.primary ? 3 : 2) : width,
    dash: input.attributes["m3e:border-style"] === "dashed" ? [8, 5] : input.attributes["m3e:border-style"] === "dotted" ? [2, 3] : [],
  }), { x: 0, y: 0, width: input.width, height: input.height }, { editorBody: true });
}

/** Tree folder box uses the same pad as the SVG selection frame: 14px each side, 6px shorter. */
function folderFrame(input: NodePaintInput): { x: number; y: number; w: number; h: number } {
  if (input.isRoot) {
    const h = input.layoutHeight || input.height;
    return { x: 0, y: (input.height - h) / 2, w: input.width, h };
  }
  const h = Math.max(8, input.height - 12);
  return { x: -14, y: 6, w: input.width + 28, h };
}

function scatterDisc(input: NodePaintInput, imageKey?: string): PaintCommand[] {
  const r = Math.max(8, Math.min(input.width, input.height) / 2);
  const selected = input.selected;
  const active = input.theme.scatterFill === "#60a5fa";
  const group = Boolean(input.collapsedGroup) && active && !selected && !input.attributes["m3e:bg"];
  const fill = input.attributes["m3e:bg"] || (selected ? "#dff3ea" : group ? "#818cf8" : input.theme.scatterFill);
  const stroke = input.relationEndpoint
    ? input.theme.accent
    : input.attributes["m3e:border"] || (selected ? (active ? "#4ade80" : "#2d8c4e") : group ? "#a78bfa" : input.theme.scatterStroke);
  const width = input.relationEndpoint ? 3 : group ? 2.5 : selected ? 3 : active ? 2 : 3;
  const commands: PaintCommand[] = [
    pathCommand(circlePath(r, r, r), paintStyle({ fill, stroke, width, dash: group ? [5, 5] : [] }), { x: 0, y: 0, width: r * 2, height: r * 2 }, { editorBody: true }),
  ];
  if (imageKey) {
    const inset = r * 2 - 6;
    commands.push(imageCommand(imageKey, 3, 3, inset, inset, "circle"));
  }
  const fontSize = input.fontSize;
  const color = input.attributes["m3e:color"] || (!input.isRoot && selected ? "#6f39ff" : input.theme.label);
  const text = linesOf(input).join(" ");
  const formula = paintLatexAt(text, fontSize, color, r * 2 + 7, r);
  if (formula) commands.push(...formula.map((command) => ({ ...command, editorBody: true })));
  else {
    const weight = input.isRoot ? 500 : selected ? 600 : 450;
    commands.push(textCommand(text, r * 2 + 7, r + fontSize * 0.35, fontSize, paintStyle({
      fill: color,
      stroke: input.theme.labelHalo,
      width: input.theme.labelHaloWidth,
      strokeFirst: true,
    }), {
      font: fontCss(fontSize, weight, false, input.theme.fontFamily),
      decoration: input.primary && !input.isRoot ? "underline" : "none",
      editorBody: true,
    }));
  }
  commands.push(...statusCommands(input));
  return commands;
}

function imageKeyOf(input: NodePaintInput): string | undefined {
  return sanitizeAgentIconAvatar(input.attributes["m3e:image"] || input.attributes["link"]);
}

const textPainter: NodePainter = {
  key: "text",
  attributes: ["m3e:bg", "m3e:border", "m3e:color", "m3e:shape", "m3e:status", "m3e:border-style", "m3e:icon"],
  measure(input) {
    const width = Math.max(80, ...linesOf(input).map((line) => labelWidth(line, input.fontSize))) + 20;
    return { w: width, h: Math.max(38, linesOf(input).length * Math.ceil(input.fontSize * 1.2) + 8) };
  },
  draw(input) {
    if (input.surface === "scatter") return scatterDisc(input);
    const commands: PaintCommand[] = [];
    const styled = Boolean(input.attributes["m3e:bg"] || input.attributes["m3e:border"] || input.attributes["m3e:shape"]);
    if (styled) commands.push(boxCommand(input, input.theme.nodeFill, input.theme.nodeStroke, 3, input.isRoot ? 60 : 12));
    else if (input.selected) {
      const frameW = input.width + 28;
      const frameH = input.height - 12;
      commands.push(pathCommand(roundRectPath(-14, 6, frameW, frameH, 12), paintStyle({
        fill: input.theme.accentSoft, stroke: input.theme.accent, width: input.primary ? 3 : 2,
      }), { x: -14, y: 6, width: frameW, height: frameH }, { editorBody: true }));
    }
    const icon = input.attributes["m3e:icon"];
    const textInput = icon ? { ...input, labelLines: linesOf(input).map((line, index) => index === 0 ? `${icon} ${line}` : line) } : input;
    commands.push(...labelCommands(textInput, styled ? 12 : 0, false));
    commands.push(...statusCommands(input), ...confidenceCommand(input));
    return commands;
  },
};

const rootPainter: NodePainter = {
  key: "root",
  attributes: ["m3e:bg", "m3e:border", "m3e:color", "m3e:shape", "m3e:status"],
  measure: textPainter.measure,
  draw(input) {
    if (input.surface === "scatter") return scatterDisc(input);
    return [
      boxCommand(input, input.theme.nodeFill, input.theme.accent, 4, input.attributes["m3e:shape"] ? 24 : 60),
      ...labelCommands(input, 0, true),
      ...statusCommands(input),
    ];
  },
};

const folderPainter: NodePainter = {
  key: "folder",
  attributes: ["m3e:bg", "m3e:border", "m3e:color", "m3e:shape", "m3e:status", "m3e:display-role", "m3e:badge"],
  measure: textPainter.measure,
  draw(input) {
    if (input.surface === "scatter") return scatterDisc(input);
    const frame = folderFrame(input);
    const commands: PaintCommand[] = [
      pathCommand(roundRectPath(frame.x, frame.y, frame.w, frame.h, 8), paintStyle({
        fill: input.attributes["m3e:bg"] || input.theme.nodeFill,
        stroke: input.attributes["m3e:border"] || input.theme.folderStroke,
        width: input.selected ? (input.primary ? 3 : 2) : 3,
      }), { x: frame.x, y: frame.y, width: frame.w, height: frame.h }, { editorBody: true }),
      ...labelCommands(input, 12, false),
      ...statusCommands(input),
    ];
    commands.push(...folderPreviewCommands(input));
    if (input.attributes["m3e:badge"] === "scope") {
      const count = input.collapsedCount ?? 0;
      const pill = count > 0 ? Math.max(26, String(Math.max(1, count)).length * 14 + 14) : 0;
      const pad = input.isRoot ? 28 : 18;
      const x = input.width + (pill ? pad + pill / 2 + 8 : 18);
      commands.push(textCommand("SCOPE", x, input.height / 2 + 6, 18, paintStyle({ fill: "#9a6b1f" }), {
        font: fontCss(18, 700, false, input.theme.fontFamily),
        letterSpacing: "0.04em",
        editorBody: true,
      }));
    }
    return commands;
  },
};

const aliasPainter: NodePainter = {
  key: "alias",
  attributes: ["m3e:bg", "m3e:color", "m3e:alias-state"],
  measure: textPainter.measure,
  draw(input) {
    if (input.surface === "scatter") return scatterDisc(input);
    const state = input.attributes["m3e:alias-state"];
    const color = state === "write" ? "#12774b" : state === "broken" ? input.theme.danger : state === "read" ? "#2f5fd9" : input.theme.label;
    const colored = { ...input, attributes: { ...input.attributes, "m3e:color": input.attributes["m3e:color"] || color } };
    const commands: PaintCommand[] = [];
    const frame = state === "write"
      ? { fill: "rgba(17,153,92,0.1)", stroke: "#11995c", dash: [] as number[] }
      : state === "broken"
        ? { fill: "rgba(214,75,75,0.1)", stroke: input.theme.danger, dash: [10, 6] }
        : state === "read"
          ? { fill: "rgba(56,115,255,0.08)", stroke: "#3873ff", dash: [6, 4] }
          : null;
    if (frame) {
      commands.push(pathCommand(roundRectPath(0, 0, input.width, input.height, 8), paintStyle({
        fill: input.attributes["m3e:bg"] || frame.fill,
        stroke: input.attributes["m3e:border"] || frame.stroke,
        width: 1.5,
        dash: frame.dash,
      }), { x: 0, y: 0, width: input.width, height: input.height }, { editorBody: true }));
    } else if (input.attributes["m3e:bg"]) {
      commands.push(boxCommand(input, input.theme.nodeFill, input.theme.nodeStroke, 2, 12));
    }
    commands.push(...labelCommands(colored, 0, false, true));
    return commands;
  },
};

const imagePainter: NodePainter = {
  key: "image",
  attributes: ["m3e:image", "link", "m3e:bg", "m3e:border", "m3e:color"],
  measure: textPainter.measure,
  draw(input) {
    const key = imageKeyOf(input);
    if (input.surface === "scatter") return scatterDisc(input, key);
    if (!key && !input.attributes["m3e:bg"] && !input.attributes["m3e:border"]) {
      return [...labelCommands(input, 0, false), ...statusCommands(input)];
    }
    const commands: PaintCommand[] = [
      boxCommand(input, "#f7f7f8", "#666666", 2, 8),
    ];
    if (key) {
      const side = Math.max(8, Math.min(input.width, input.height) - 8);
      commands.push(imageCommand(key, 4, 4, side, side, "rect"));
      commands.push(...labelCommands(input, side + 10, false));
    } else {
      commands.push(...labelCommands(input, 12, false));
    }
    return commands;
  },
};

registerNodePainter(textPainter);
registerNodePainter(rootPainter);
registerNodePainter(folderPainter);
registerNodePainter(aliasPainter);
registerNodePainter(imagePainter);
