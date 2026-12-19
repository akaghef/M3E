import { describe, expect, it } from "vitest";
import { SigmaContext, evaluateDerived } from "../../src/shared/derived_values";
import { BUILTIN_SIGMA_TYPES, MONEY_ATTR, MONEY_EXTENSION_REF, formatRange, formatYen, isMoneyNode, moneyCardContent } from "../../src/shared/money_card";
import type { AppState, TreeNode } from "../../src/shared/types";

const money = (id: string, parentId: string, attrs: Record<string, string>, children: string[] = []): TreeNode =>
  ({ id, parentId, children, text: id, collapsed: false, details: "", note: "", link: "", nodeType: "text",
    attributes: attrs, extensions: [MONEY_EXTENSION_REF] }) as TreeNode;

describe("money card", () => {
  it("formats yen without mixing units", () => {
    expect(formatYen(300000)).toBe("30万円");
    expect(formatYen(15000)).toBe("1.5万円");
    expect(formatYen(8000)).toBe("8,000円");
    expect(formatYen(11462000)).toBe("1,146万円");
    expect(formatRange([150000, 250000])).toBe("15〜25万円");
    expect(formatRange([260000, 260000])).toBe("26万円");
    expect(formatRange([0, 286000])).toBe("0〜28.6万円");
    expect(formatRange([2000, 20000])).toBe("0.2〜2万円");
  });

  it("recognises money by its extension, not by a core node type", () => {
    expect(isMoneyNode({ extensions: [MONEY_EXTENSION_REF] })).toBe(true);
    expect(isMoneyNode({ extensions: ["m3e:nodeType:task@1"] })).toBe(false);
    expect(isMoneyNode({})).toBe(false);
  });

  it("draws an item from its own attributes", () => {
    const card = moneyCardContent({ [MONEY_ATTR.min]: "150000", [MONEY_ATTR.max]: "250000", [MONEY_ATTR.freq]: "月", [MONEY_ATTR.wallet]: "法人" });
    expect(card.moneyKind).toBe("明細");
    expect(card.amount).toBe("15〜25万円／月");
    expect(card.totals).toEqual([]);
  });

  it("draws totals from Σ values, keeps flows apart, and compares the stated total", () => {
    const nodes: Record<string, TreeNode> = {
      root: { id: "root", parentId: null, children: ["init", "income"], text: "", collapsed: false, details: "", note: "", link: "", attributes: {}, nodeType: "text" } as TreeNode,
      init: money("init", "root", { [MONEY_ATTR.kind]: "集計", [MONEY_ATTR.stated]: "600000" }, ["a", "b", "c"]),
      a: money("a", "init", { [MONEY_ATTR.min]: "520000" }, ["a1"]),
      a1: money("a1", "a", { [MONEY_ATTR.min]: "999999" }),
      b: money("b", "init", { [MONEY_ATTR.min]: "20000", [MONEY_ATTR.max]: "50000" }),
      c: money("c", "init", {}),
      income: money("income", "root", { [MONEY_ATTR.kind]: "区分", [MONEY_ATTR.flow]: "入金" }, ["fee"]),
      fee: money("fee", "income", { [MONEY_ATTR.flow]: "入金", [MONEY_ATTR.min]: "5000", [MONEY_ATTR.freq]: "月" }),
    };
    const state = { rootId: "root", nodes } as AppState;
    const ctx = new SigmaContext(BUILTIN_SIGMA_TYPES);

    const init = moneyCardContent(nodes.init!.attributes, evaluateDerived(state, ctx, "init"));
    expect(init.totals).toEqual(["一回 54〜57万円"]);
    expect(init.gap).toBe("over");
    expect(init.stated).toBe("言われた60万円（差 +3万円）");
    expect(init.footer).toBe("明細 3件・未定 1件");

    const income = moneyCardContent(nodes.income!.attributes, evaluateDerived(state, ctx, "income"));
    expect(income.totals).toEqual(["月 5,000円"]);
    // An item has no Σ values (`on` limits them to 区分 and 集計).
    expect(evaluateDerived(state, ctx, "a")).toEqual({});
  });
});
