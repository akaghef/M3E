import type { PaintCommand } from "./webgl_scene_tiles";
import { circlePath, fontCss, imageCommand, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerContentPainter, registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";
import type { AgentCardData, AgentCardSprite, AgentSemanticColor } from "../shared/agent_node";
import { agentCardCharacterWidth, formatAgentCardAge, wrapAgentCardText } from "../shared/agent_node";
import { agentNodeLod, agentNodeMetric, readAgentNode } from "../shared/agent_node_data";
import type { TreeNode } from "../shared/types";

const STACK = 5;
const AUTHORED_GAP = 0.75;
const NETWORK_GAP = 8;
const NETWORK_PAD = 12;

const SEMANTIC: Record<AgentSemanticColor, { stroke: string; ink: string }> = {
  normal: { stroke: "#3978d4", ink: "#245ca8" },
  awaiting: { stroke: "#e5b91f", ink: "#8a6a00" },
  stalled: { stroke: "#df7b24", ink: "#a34f0b" },
  done: { stroke: "#34935c", ink: "#247444" },
  error: { stroke: "#c94747", ink: "#a52f2f" },
  archived: { stroke: "#7d8797", ink: "#586171" },
  unset: { stroke: "#687181", ink: "#687181" },
};

function withAlpha(hex: string, alpha: number): string {
  const raw = hex.replace("#", "");
  const value = Number.parseInt(raw, 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red},${green},${blue},${alpha})`;
}

function cardOf(input: NodePaintInput): AgentCardData | null {
  if (input.agent?.card) return input.agent.card;
  const node = {
    id: input.id,
    parentId: null,
    children: [],
    text: input.text,
    collapsed: false,
    details: input.body,
    note: "",
    attributes: input.attributes,
    link: "",
  } as TreeNode;
  return readAgentNode(node);
}

function fit(value: string, width: number, size: number): string {
  const lines = wrapAgentCardText(value, Math.max(1, width), size);
  return lines.length > 1 ? `${(lines[0] || "").slice(0, -1)}…` : value;
}

function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function spriteFrame(sprite: AgentCardSprite, frameTime: number): { x: number; y: number; width: number; height: number; offsetX: number; offsetY: number } | null {
  const frames = sprite.sourceFrames;
  if (sprite.gridStatus !== "visually-verified-regions" || !frames?.length) return null;
  if (!sprite.animate || frames.length < 2 || reducedMotion()) return frames[0]!;
  const fps = Math.max(1, sprite.fps || 1);
  return frames[Math.floor(frameTime / (1000 / fps)) % frames.length]!;
}

/** One image command for every frame, so a sprite tick does not allocate paint slots. */
function spriteCommands(input: NodePaintInput, sprite: AgentCardSprite | undefined, icon: string, x: number, y: number, w: number, h: number): PaintCommand[] {
  if (!sprite) {
    return [
      pathCommand(roundRectPath(x, y, w, h, 12), paintStyle({ fill: "#eef1f5", stroke: "#adb5c1", width: 1, dash: [3, 2] }), { x, y, width: w, height: h }),
      textCommand(icon || "·", x + w / 2 - 4, y + h / 2 + 3, 9, paintStyle({ fill: "#586270" }), { font: fontCss(9, 450) }),
    ];
  }
  const frame = spriteFrame(sprite, input.agent?.frameTime ?? 0);
  if (!frame) {
    return [
      pathCommand(roundRectPath(x, y, w, h, 8), paintStyle({ fill: "none", stroke: "#687181", width: 1, dash: [3, 3] }), { x, y, width: w, height: h }),
      textCommand("未取込", x + 4, y + h / 2 + 3, 10, paintStyle({ fill: "#687181" }), { font: fontCss(10, 450) }),
    ];
  }
  const scale = Math.min(w / Math.max(1, sprite.frameWidth), h / Math.max(1, sprite.frameHeight));
  const destW = frame.width * scale;
  const destH = frame.height * scale;
  const destX = x + (w - sprite.frameWidth * scale) / 2 + frame.offsetX * scale;
  const destY = y + (h - sprite.frameHeight * scale) / 2 + frame.offsetY * scale;
  return [imageCommand(sprite.imageUrl, destX, destY, destW, destH, "rect", {
    x: frame.x, y: frame.y, w: frame.width, h: frame.height,
  })];
}

function stackSurfaces(width: number, height: number, actorCount: number, fill: string, stroke: string, strokeWidth: number, radius: number, attention: boolean): PaintCommand[] {
  const commands: PaintCommand[] = [];
  for (let layer = actorCount - 1; layer >= 0; layer -= 1) {
    const offset = layer * STACK;
    const front = layer === 0;
    const originX = offset + 0.75;
    const originY = (actorCount - 1) * STACK - offset + 0.75;
    const box = { x: offset, y: (actorCount - 1) * STACK - offset, width, height };
    commands.push(pathCommand(roundRectPath(originX, originY, width - 1.5, height - 1.5, radius), paintStyle({
      fill: front ? fill : "rgba(255,255,255,0.7)",
      stroke: "none",
    }), box));
    if (front) {
      commands.push(pathCommand(roundRectPath(originX, originY, width - 1.5, height - 1.5, radius), paintStyle({
        fill: "none",
        stroke: attention ? "#e5b91f" : stroke,
        width: attention ? 2.5 : strokeWidth,
        strokeOpacity: attention ? 1 : 0.38,
      }), box));
    }
  }
  return commands;
}

function drawAuthored(input: NodePaintInput, card: AgentCardData): PaintCommand[] {
  const color = SEMANTIC[card.semanticColor ?? "unset"];
  // agent_node.css lights the text only on Disperse in the dark scheme.
  const lit = input.theme.dark && input.surface === "scatter";
  const ink = lit
    ? { name: "#e6edf7", header: "#e6edf7", value: "#aebed4", meta: "#aebed4", state: color.stroke }
    : { name: "#252d38", header: "#242c37", value: "#485261", meta: "#505a68", state: color.ink };
  const lod = agentNodeLod(input.agent?.zoom ?? input.zoom ?? 1);
  const actorCount = card.actorCount;
  const stack = (actorCount - 1) * STACK;
  const attention = card.attention;
  if (lod === "far") {
    const size = 64;
    return [
      ...stackSurfaces(size, size, actorCount, "#ffffff", color.stroke, 1.8, 12, attention),
      pathCommand(circlePath(54, 10 + stack, 5), paintStyle({ fill: color.stroke, stroke: "rgba(32,38,49,0.45)", width: 1 }), { x: 49, y: 5 + stack, width: 10, height: 10 }),
      ...spriteCommands(input, input.agent?.sprite, card.icon, 10, 10 + stack, 44, 44),
    ];
  }
  if (lod === "middle") {
    const cardWidth = Math.max(220, Math.min(input.width || 320, 320));
    const cardHeight = 60;
    const age = formatAgentCardAge(input.agent?.displayAt ?? Date.now(), card.lastActiveAt);
    return [
      ...stackSurfaces(cardWidth, cardHeight, actorCount, withAlpha(color.stroke, 0.1), color.stroke, 1, 12, attention),
      ...spriteCommands(input, input.agent?.sprite, card.icon, 8, 8 + stack, 48, 44),
      textCommand(fit(card.name || "—", cardWidth - 134, 12), 64, 21 + stack, 12, paintStyle({ fill: ink.name }), { font: fontCss(12, 650) }),
      textCommand(age, cardWidth - 48, 21 + stack, 10, paintStyle({ fill: ink.meta }), { font: fontCss(10, 550) }),
      textCommand(fit(card.title, cardWidth - 76, 14), 64, 44 + stack, 14, paintStyle({ fill: ink.header }), { font: fontCss(14, 650) }),
    ];
  }
  const cardWidth = Math.max(240, (input.width || 320) - stack);
  const cardHeight = 128;
  const innerX = AUTHORED_GAP;
  const innerY = AUTHORED_GAP + stack;
  const innerWidth = cardWidth - AUTHORED_GAP * 2;
  const iconWidth = Math.max(48, Math.min(72, Math.round(innerWidth * 0.19)));
  const iconX = innerX + 10;
  const iconY = innerY + 29;
  const textX = iconX + iconWidth + 10;
  const textRight = innerX + innerWidth - 10;
  const textWidth = Math.max(1, textRight - textX);
  const fill = (card.semanticColor ?? "unset") === "unset" ? "#ffffff" : withAlpha(color.stroke, 0.1);
  const commands = stackSurfaces(cardWidth, cardHeight, actorCount, fill, color.stroke, 1, 12, attention);
  commands.push(...spriteCommands(input, input.agent?.sprite, card.icon, iconX, iconY, iconWidth, 80));
  const header = [card.realm || "—", card.team || card.role || "—", card.name || "—"];
  let cursor = textX;
  header.forEach((value) => {
    const shown = fit(value, textWidth * 0.3, 12);
    commands.push(textCommand(shown, cursor, innerY + 19, 12, paintStyle({ fill: ink.header }), { font: fontCss(12, 650) }));
    cursor += Array.from(shown).reduce((sum, char) => sum + agentCardCharacterWidth(char, 12), 0) + 13;
  });
  const title = wrapAgentCardText(card.title, textWidth - 4, 17).slice(0, 1);
  commands.push(textCommand(title[0] || "", textX, innerY + 42, 17, paintStyle({ fill: ink.header }), { font: fontCss(17, 650) }));
  commands.push(pathCommand(`M ${textX} ${innerY + 49} H ${textRight}`, paintStyle({ fill: "none", stroke: "#bcc7d7", width: 0.8 }), { x: textX, y: innerY + 48, width: textWidth, height: 2 }));
  wrapAgentCardText(card.message, textWidth - 5, 11).slice(0, 2).forEach((line, index) => {
    commands.push(textCommand(line, textX, innerY + 65 + index * 15, 11, paintStyle({ fill: ink.value }), { font: fontCss(11, 450) }));
  });
  const age = formatAgentCardAge(input.agent?.displayAt ?? Date.now(), card.lastActiveAt);
  const state = card.lifecycleState || "";
  commands.push(pathCommand(`M ${textX} ${innerY + 100} H ${textRight}`, paintStyle({ fill: "none", stroke: "#bcc7d7", width: 0.8 }), { x: textX, y: innerY + 99, width: textWidth, height: 2 }));
  commands.push(textCommand(fit(card.model, textWidth * 0.44, 10), textX, innerY + 113, 10, paintStyle({ fill: ink.meta }), { font: fontCss(10, 550) }));
  commands.push(textCommand(age, textX + textWidth * 0.48, innerY + 113, 10, paintStyle({ fill: ink.meta }), { font: fontCss(10, 550) }));
  commands.push(textCommand(fit(state, textWidth * 0.38, 10), textRight - 36, innerY + 113, 10, paintStyle({ fill: ink.state }), { font: fontCss(10, 750) }));
  if (input.selected) {
    commands.push(pathCommand(roundRectPath(0, 0, cardWidth + stack, cardHeight + stack, 12), paintStyle({
      fill: "none", stroke: "#739fea", width: 2,
    }), { x: 0, y: 0, width: cardWidth + stack, height: cardHeight + stack }));
  }
  return commands;
}

function drawNetwork(input: NodePaintInput, card: AgentCardData): PaintCommand[] {
  const width = Math.max(240, input.width || 320);
  const height = Math.round(width / 2);
  const innerX = NETWORK_GAP;
  const innerY = NETWORK_GAP;
  const innerW = width - NETWORK_GAP * 2;
  const innerH = height - NETWORK_GAP * 2;
  const iconW = Math.round(innerW * 0.23);
  const iconX = innerX + NETWORK_PAD;
  const iconY = innerY + NETWORK_PAD;
  const iconH = innerH - NETWORK_PAD * 2;
  const textX = iconX + iconW + 16;
  const textRight = innerX + innerW - NETWORK_PAD;
  const textW = Math.max(1, textRight - textX);
  const rowGap = (innerH - NETWORK_PAD * 2) / 4;
  const row1 = innerY + NETWORK_PAD + 13;
  const header = [card.realm, card.role, card.name].filter(Boolean).join(" , ") || "—";
  const age = formatAgentCardAge(input.agent?.displayAt ?? Date.now(), card.lastActiveAt);
  const state = card.lifecycleState || "";
  const attention = card.attention;
  const commands: PaintCommand[] = [
    pathCommand(roundRectPath(0.75, 0.75, width - 1.5, height - 1.5, 20), paintStyle({
      fill: "#ffffff",
      stroke: attention ? "#e5b91f" : "#3978d4",
      width: attention ? 3 : 2,
    }), { x: 0, y: 0, width, height }),
    pathCommand(roundRectPath(innerX, innerY, innerW, innerH, 16), paintStyle({
      fill: "#f8fafc", stroke: "#9aa9bc", width: 1,
    }), { x: innerX, y: innerY, width: innerW, height: innerH }),
    ...spriteCommands(input, input.agent?.sprite, card.icon, iconX, iconY, iconW, iconH),
    textCommand(header, textX, row1, 12, paintStyle({ fill: "#243044" }), { font: fontCss(12, 600) }),
  ];
  [card.title, card.message].forEach((value, index) => {
    const y = row1 + rowGap * (index + 1);
    commands.push(pathCommand(`M ${textX} ${y + 3} H ${textRight}`, paintStyle({ fill: "none", stroke: "#9aa9bc", width: 1 }), { x: textX, y: y + 2, width: textW, height: 2 }));
    commands.push(textCommand(fit(value, textW - 8, 11), textX + 5, y, 11, paintStyle({ fill: "#243044" }), { font: fontCss(11, 450) }));
  });
  const metaY = row1 + rowGap * 3;
  commands.push(textCommand(fit(card.model, textW * 0.4, 10), textX, metaY, 10, paintStyle({ fill: "#243044" }), { font: fontCss(10, 450) }));
  commands.push(textCommand(age, textX + textW * 0.5, metaY, 10, paintStyle({ fill: "#243044" }), { font: fontCss(10, 450) }));
  commands.push(textCommand(fit(state, textW * 0.3, 10), textRight - 40, metaY, 10, paintStyle({ fill: "#243044" }), { font: fontCss(10, 650) }));
  if (input.selected) {
    commands.push(pathCommand(roundRectPath(0, 0, width, height, 20), paintStyle({
      fill: "none", stroke: "#3c8dff", width: 2,
    }), { x: 0, y: 0, width, height }));
  }
  return commands;
}

const agentPainter: NodePainter = {
  key: "agent-card",
  attributes: ["m3e:agent"],
  layout: "own",
  select: (input) => Boolean(cardOf(input)),
  measure: (input) => {
    const card = cardOf(input);
    if (!card) return { w: Math.max(80, input.width || 120), h: Math.max(38, input.height || 38) };
    if (input.agent?.network) {
      const width = Math.max(240, input.width || 320);
      return { w: width, h: Math.round(width / 2) };
    }
    return agentNodeMetric(card);
  },
  draw: (input) => {
    const card = cardOf(input);
    if (!card) return [];
    return input.agent?.network ? drawNetwork(input, card) : drawAuthored(input, card);
  },
};

registerNodePainter(agentPainter);
registerContentPainter(agentPainter);
