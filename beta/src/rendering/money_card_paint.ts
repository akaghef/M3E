import { MONEY_ATTR, MONEY_CARD_SIZE, MONEY_EXTENSION, moneyCardContent, moneyKindOf } from "../shared/money_card";
import type { PaintCommand } from "./webgl_scene_tiles";
import { fontCss, labelWidth, paintStyle, pathCommand, roundRectPath, textCommand } from "./paint_factory";
import { registerNodePainter, type NodePaintInput, type NodePainter } from "./node_draw_registry";

// Same parts, sizes and colours as `.money-card` in viewer.css, which Lane, Radial, Axial and System still use.
const LEFT = 14;
const RIGHT = 11;
const GAP = 5;
const TITLE_BASELINE = 19.5;
const VALUE_BASELINE = 39.5;

const KIND_PILL: Record<string, [fill: string, color: string]> = {
  "区分": ["#e9edf3", "#46566e"],
  "集計": ["#f6ecd7", "#8a5a12"],
  "明細": ["#e8f0fb", "#2f5d98"],
};
const STATUS_PILL: Record<string, [fill: string, color: string]> = {
  "確定": ["#e6f4ec", "#1f7148"],
  "見込み": ["#eef3fb", "#3d6799"],
  "試算": ["#fff3df", "#925d19"],
  "不明": ["#fff0ed", "#a34e40"],
};
const CARD_FILL: Record<string, string> = { "明細": "#ffffff", "区分": "#f6f8fb", "集計": "#fbf8f1" };
const GAP_COLOR = { "": "#5b6a82", match: "#1f7148", over: "#b2412f", under: "#b2412f" } as const;

function ellipsize(text: string, maxWidth: number, fontSize: number, weight: number): string {
  if (maxWidth <= 0) return "";
  if (labelWidth(text, fontSize, weight) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length && labelWidth(`${chars.join("")}…`, fontSize, weight) > maxWidth) chars.pop();
  return chars.length ? `${chars.join("")}…` : "";
}

function drawMoney(input: NodePaintInput): PaintCommand[] {
  const card = moneyCardContent(input.attributes, input.derived);
  const { w, h } = MONEY_CARD_SIZE[card.moneyKind];
  const top = (input.height - h) / 2;
  const family = input.theme.fontFamily;
  const commands: PaintCommand[] = [];
  const bounds = { x: 0, y: top, width: w, height: h };
  const text = (value: string, x: number, baseline: number, size: number, weight: number, color: string): number => {
    if (!value) return 0;
    const width = labelWidth(value, size, weight);
    commands.push(textCommand(value, x, top + baseline, size, paintStyle({ fill: color }), {
      font: fontCss(size, weight, false, family),
      bounds: { x, y: top + baseline - size, width: Math.max(1, width), height: size * 1.4 },
    }));
    return width;
  };

  commands.push(
    pathCommand(roundRectPath(0.5, top + 0.5, w - 1, h - 1, 7.5), paintStyle({
      fill: CARD_FILL[card.moneyKind], stroke: "#cfd8e3", width: 1, cap: "butt", dash: card.moneyKind === "区分" ? [3, 3] : [],
    }), bounds),
    // The CSS left border: the outer curve of the card, the inner curve 4px in.
    pathCommand([
      `M 8 ${top}`, `Q 0 ${top} 0 ${top + 8}`, `V ${top + h - 8}`, `Q 0 ${top + h} 8 ${top + h}`,
      `V ${top + h - 1}`, `Q 4 ${top + h - 1} 4 ${top + h - 8}`, `V ${top + 8}`, `Q 4 ${top + 1} 8 ${top + 1}`, "Z",
    ].join(" "), paintStyle({ fill: card.flow === "入金" ? "#2f8a5b" : "#c2564b" }), { x: 0, y: top, width: 8, height: h }),
  );

  let x = LEFT;
  const pill = (value: string, colors: [string, string]): void => {
    if (!value) return;
    const width = labelWidth(value, 10.5, 650) + 10;
    const y = top + TITLE_BASELINE - 10.5;
    commands.push(pathCommand(roundRectPath(x, y, width, 13.65, 4), paintStyle({ fill: colors[0] }), { x, y, width, height: 13.65 }));
    text(value, x + 5, TITLE_BASELINE, 10.5, 650, colors[1]);
    x += width + GAP;
  };
  pill(card.moneyKind, KIND_PILL[card.moneyKind] || ["#eff1f5", "#546378"]);
  pill(card.status, STATUS_PILL[card.status] || ["#eff1f5", "#546378"]);
  const end = w - RIGHT;
  const walletWidth = card.wallet ? labelWidth(card.wallet, 10, 600) : 0;
  text(ellipsize(input.text, end - walletWidth - GAP - x, 13, 700), x, TITLE_BASELINE, 13, 700, "#172340");
  text(card.wallet, end - walletWidth, TITLE_BASELINE, 10, 600, "#67758a");

  x = LEFT;
  x += text(card.moneyKind === "明細" ? card.amount : card.totals.join("｜"), x, VALUE_BASELINE, 14, 700, "#20304d") + GAP;
  if (card.stated) {
    const weight = card.gap === "over" || card.gap === "under" ? 650 : 450;
    x += text(card.stated, x, VALUE_BASELINE, 11, weight, GAP_COLOR[card.gap]) + GAP;
  }
  const footer = ellipsize(card.footer, end - x, 10.5, 450);
  text(footer, end - labelWidth(footer, 10.5, 450), VALUE_BASELINE, 10.5, 450, "#7a879b");

  if (input.selected) {
    commands.push(pathCommand(roundRectPath(0, top, w, h, 8), paintStyle({ stroke: "#5473c4", width: 2 }), {
      x: -1, y: top - 1, width: w + 2, height: h + 2,
    }));
  }
  return commands;
}

const moneyPainter: NodePainter = {
  key: MONEY_EXTENSION,
  attributes: Object.values(MONEY_ATTR),
  layout: "own",
  measure: (input) => MONEY_CARD_SIZE[moneyKindOf(input.attributes)],
  draw: drawMoney,
};

registerNodePainter(moneyPainter);
