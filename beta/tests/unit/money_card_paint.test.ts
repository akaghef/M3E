import { describe, expect, it } from "vitest";
import "../../src/rendering/direct_scene";
import { emptyPaintInput, extensionAttributeKeys, ownNodeMeasure, painterFor, registerNodePainter, resolvePainter, unregisterNodePainter, type NodeDerivedValue } from "../../src/rendering/node_draw_registry";
import { MONEY_ATTR, MONEY_CARD_SIZE, MONEY_EXTENSION, MONEY_EXTENSION_REF, MONEY_SIGMA } from "../../src/shared/money_card";
import { THEMES } from "../../src/shared/design_tokens";

const { states } = THEMES.light;

const input = (attrs: Partial<Record<keyof typeof MONEY_ATTR, string>>, more: { derived?: Record<string, NodeDerivedValue>; nodeType?: string; selected?: boolean; text?: string } = {}) => {
  const attributes = Object.fromEntries(Object.entries(attrs).map(([key, value]) => [MONEY_ATTR[key as keyof typeof MONEY_ATTR], value]));
  const base = { text: "主翼", extensions: [MONEY_EXTENSION_REF], attributes, ...more };
  const size = ownNodeMeasure(emptyPaintInput(base));
  return emptyPaintInput({ ...base, width: size?.w, height: size?.h });
};
const draw = (paint: ReturnType<typeof input>) => resolvePainter(paint).draw(paint);
const texts = (paint: ReturnType<typeof input>) => draw(paint).filter((command) => command.kind === "text").map((command) => command.text);
const totals = (min: Record<string, number>, max: Record<string, number>, n: number, missing = 0) => ({
  [MONEY_SIGMA.min]: { value: min, n, missing }, [MONEY_SIGMA.max]: { value: max, n, missing },
});
const fillOf = (paint: ReturnType<typeof input>, start: string) => draw(paint).find((command) => command.text?.startsWith(start))?.style.fill;

describe("money painter", () => {
  it("draws an item: pills, title, wallet, amount and source", () => {
    const item = input({ kind: "明細", flow: "出金", min: "250000", max: "300000", status: "見込み", wallet: "部", source: "見積書" });
    expect(texts(item)).toEqual(["明細", "見込み", "主翼", "部", "25〜30万円（一回）", "見積書"]);
    expect(ownNodeMeasure(item)).toEqual(MONEY_CARD_SIZE["明細"]);
    expect(draw(item)[1]!.style.fill).toBe(states.error.line);
    expect(draw(input({ flow: "入金" }))[1]!.style.fill).toBe(states.done.line);
  });

  it("shows an item without an amount as undecided", () => {
    expect(texts(input({}))).toEqual(["明細", "主翼", "金額未定"]);
  });

  it("draws group totals from the Σ values it is given", () => {
    const group = input({ kind: "区分" }, { derived: totals({ "一回": 265000, "月": 8000 }, { "一回": 315000, "月": 8000 }, 3, 1) });
    expect(texts(group)).toEqual(["区分", "主翼", "一回 26.5〜31.5万円｜月 8,000円", "明細 3件・未定 1件"]);
    expect(ownNodeMeasure(group)).toEqual(MONEY_CARD_SIZE["区分"]);
    expect(draw(group)[0]!.style.dash).not.toEqual([]);
    expect(texts(input({ kind: "集計" }))).toEqual(["集計", "主翼", "内訳なし"]);
  });

  it("compares a stated total: over, under and matching", () => {
    const derived = totals({ "一回": 265000 }, { "一回": 315000 }, 2);
    const at = (stated: string) => input({ kind: "集計", stated }, { derived });
    expect(texts(at("450000"))).toContain("言われた45万円（差 +13.5万円）");
    expect(texts(at("200000"))).toContain("言われた20万円（差 −6.5万円）");
    expect(texts(at("300000"))).toContain("言われた30万円");
    expect([fillOf(at("450000"), "言われた"), fillOf(at("200000"), "言われた"), fillOf(at("300000"), "言われた")]).toEqual([states.error.ink, states.error.ink, states.done.ink]);
  });

  it("keeps every part inside the card when the title is long", () => {
    const long = input({ wallet: "法人", status: "見込み", source: "とても長い見積書の名前".repeat(5) }, { text: "とても長い名前".repeat(12) });
    for (const command of draw(long)) expect(command.bounds.x + command.bounds.width).toBeLessThanOrEqual(MONEY_CARD_SIZE["明細"].w + 0.01);
    expect(texts(long).some((text) => text?.endsWith("…"))).toBe(true);
  });

  it("leaves an alias to the alias painter", () => {
    expect(resolvePainter(input({}, { nodeType: "alias" })).key).toBe("alias");
  });

  it("falls back to plain text when the painter is not registered, and keeps the values", () => {
    const painter = painterFor(MONEY_EXTENSION)!;
    const item = input({ min: "1000" });
    unregisterNodePainter(MONEY_EXTENSION);
    try {
      expect(resolvePainter(item).key).toBe("text");
      expect(extensionAttributeKeys(item.extensions)).toEqual([]);
      expect(item.attributes[MONEY_ATTR.min]).toBe("1000");
    } finally {
      registerNodePainter(painter);
    }
    expect(resolvePainter(item).key).toBe(MONEY_EXTENSION);
  });
});
