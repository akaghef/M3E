import { describe, expect, it } from "vitest";
import { SigmaContext, evaluateDerived } from "../../src/shared/derived_values";
import { extensionDefShapeError } from "../../src/shared/record_model/extensions";
import { BUILTIN_SIGMA_TYPES } from "../../src/shared/money_card";
import type { AppState, TreeNode } from "../../src/shared/types";
import { layout, type LayoutLeadSlot, type LayoutNodeMetric, type LayoutNodePosition } from "../../src/shared/layout_port";
import {
  TASK_ATTR,
  TASK_EXTENSION,
  TASK_EXTENSION_DEF,
  TASK_EXTENSION_REF,
  TASK_SIGMA,
  TASK_STATUS_VALUES,
  dueFromLocalDate,
  isTaskOverdue,
  localDateFromDue,
  parseAssignee,
  serializeAssignee,
} from "../../src/shared/task_node";
import { emptyPaintInput, painterFor, resolvePainter } from "../../src/rendering/node_draw_registry";
import { DEFAULT_THEME } from "../../src/rendering/paint_factory";
import { hitTestPainted } from "../../src/rendering/scene_hit";
import type { DirectPart } from "../../src/rendering/direct_types";
import { enterConfirms, fieldLeadMetric, layoutFieldHits, splitFieldLead } from "../../src/rendering/node_fields";
import "../../src/rendering/task_card";

const painter = painterFor(TASK_EXTENSION)!;

function node(id: string, parentId: string | null, children: string[], attributes: Record<string, string> = {}, more: Partial<TreeNode> = {}): TreeNode {
  return { id, parentId, children, text: id, collapsed: false, details: "", note: "", attributes, link: "", nodeType: "text", ...more } as TreeNode;
}

function task(id: string, parentId: string, children: string[] = [], attributes: Record<string, string> = {}): TreeNode {
  return node(id, parentId, children, attributes, { extensions: [TASK_EXTENSION_REF] });
}

function textsOf(input: Parameters<typeof emptyPaintInput>[0]): string[] {
  return painter.draw(emptyPaintInput({ theme: DEFAULT_THEME, extensions: [TASK_EXTENSION_REF], surface: "tree", ...input }))
    .filter((command) => command.kind === "text")
    .map((command) => command.text ?? "");
}

function rectOf(position: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: position.x, y: position.y - position.h / 2, w: position.w, h: position.h };
}

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function place(direction: "right" | "down" | "up" | "left", lead: boolean): { pos: Record<string, LayoutNodePosition>; leads?: LayoutLeadSlot[] } {
  const children: Record<string, string[]> = { root: ["a", "b"], a: ["c"], b: [], c: [] };
  const boxes: Record<string, LayoutNodeMetric> = {
    root: { w: 120, h: 40 },
    a: { w: 100, h: 36, ...(lead ? { lead: fieldLeadMetric(5, 0, direction === "right" || direction === "left") } : {}) },
    b: { w: 90, h: 32 },
    c: { w: 80, h: 30 },
  };
  return layout({
    nodeIds: ["root", "a", "b", "c"],
    childrenOf: (id) => children[id] ?? [],
    graphLinks: [],
  }, boxes, "tree", { direction, displayRootId: "root" });
}

describe("task extension", () => {
  it("matches the extensionDef shape, field order, and the two Σ names", () => {
    expect(extensionDefShapeError(TASK_EXTENSION_DEF)).toBeUndefined();
    expect(TASK_EXTENSION_DEF.fields.map((field) => field.name)).toEqual(["status", "assignee", "due", "priority", "doneCondition"]);
    expect(TASK_EXTENSION_DEF.fields[0]?.values).toEqual([...TASK_STATUS_VALUES]);
    expect(TASK_EXTENSION_DEF.derived?.map((def) => def.name)).toEqual([TASK_SIGMA.waiting, TASK_SIGMA.byStatus]);
    expect(BUILTIN_SIGMA_TYPES.map((def) => def.name)).toContain(TASK_EXTENSION);
  });

  it("stores the end of the chosen local day and treats that instant as not overdue", () => {
    const iso = dueFromLocalDate("2026-12-11");
    expect(iso).toBe(new Date(2026, 11, 11, 23, 59, 59, 999).toISOString());
    expect(localDateFromDue(iso)).toBe("2026-12-11");
    expect(dueFromLocalDate("2026-02-31")).toBeUndefined();
    const end = Date.parse(iso!);
    expect(isTaskOverdue(iso, "open", end)).toBe(false);
    expect(isTaskOverdue(iso, "open", end + 1)).toBe(true);
    expect(isTaskOverdue(iso, "done", end + 1)).toBe(false);
    expect(isTaskOverdue(iso, "dropped", end + 1)).toBe(false);
  });

  it("reads assignee only as a JSON array of ids", () => {
    expect(parseAssignee('["ag-1","ag-2"]')).toEqual(["ag-1", "ag-2"]);
    expect(parseAssignee("ag-1")).toEqual([]);
    expect(parseAssignee("{")).toEqual([]);
    expect(serializeAssignee([])).toBeUndefined();
    expect(serializeAssignee(["ag-1"])).toBe('["ag-1"]');
  });
});

describe("task card", () => {
  it("resolves from the extension and offers the five fields", () => {
    expect(resolvePainter({ extensions: [TASK_EXTENSION_REF], nodeType: "text", isRoot: false, surface: "tree" })).toBe(painter);
    expect(painter.fields?.(emptyPaintInput())?.map((region) => region.key)).toEqual([
      TASK_ATTR.status, TASK_ATTR.assignee, TASK_ATTR.due, TASK_ATTR.priority, TASK_ATTR.doneCondition,
    ]);
  });

  it("grows with plain text, and puts everything it draws and offers inside its box", () => {
    const attributes = {
      [TASK_ATTR.status]: "open", [TASK_ATTR.due]: dueFromLocalDate("2027-01-10")!, [TASK_ATTR.priority]: "0",
      [TASK_ATTR.assignee]: '["known"]', [TASK_ATTR.doneCondition]: "長い完了条件".repeat(9),
    };
    const sizes = [13, 44].map((fontSize) => {
      const input = { theme: DEFAULT_THEME, extensions: [TASK_EXTENSION_REF], surface: "tree" as const, text: "長い題名".repeat(20), attributes, refLabels: { known: "青木" }, now: 0, fontSize };
      const { w, h } = painter.measure(emptyPaintInput(input));
      const placed = emptyPaintInput({ ...input, width: w, height: h });
      const text = painter.draw(placed).filter((command) => command.kind === "text");
      for (const { bounds } of text) expect(bounds.x + bounds.width).toBeLessThanOrEqual(w);
      for (const field of painter.fields!(placed)) expect([field.x >= 0, field.y >= 0, field.x + field.w <= w, field.y + field.h <= h], field.key).toEqual([true, true, true, true]);
      return { w, h, title: Math.max(...text.map((command) => command.fontSize ?? 0)) };
    });
    expect(sizes.map(({ title }) => title)).toEqual([13, 44 * 0.8]);
    // Two lines of title at most, and one row of values.
    expect(sizes[1]!.w / sizes[1]!.h).toBeGreaterThan(6);
  });

  it("draws the waiting pill, progress, an empty due, and names instead of ids", () => {
    const due = dueFromLocalDate("2020-01-02")!;
    const rawId = "agent-raw-id";
    const shown = textsOf({
      text: "調査",
      attributes: { [TASK_ATTR.assignee]: JSON.stringify([rawId, "known"]), [TASK_ATTR.due]: due, [TASK_ATTR.status]: "open" },
      refLabels: { known: "青木" },
      now: Date.parse(due) + 1,
      derived: {
        [TASK_SIGMA.waiting]: { value: 2, n: 2, missing: 0 },
        [TASK_SIGMA.byStatus]: { value: { done: 2, dropped: 1, open: 1 }, n: 4, missing: 0 },
      },
    });
    expect(shown).toContain("待ち");
    expect(shown).toContain("完了 2 / 3");
    expect(shown).toEqual(expect.arrayContaining(["1/2(木)", "1日超過"]));
    expect(shown.join(" ")).toContain("（名前なし）");
    expect(shown.join(" ")).toContain("青木");
    expect(shown.join(" ")).not.toContain(rawId);
    const overdue = painter.draw(emptyPaintInput({
      theme: DEFAULT_THEME,
      extensions: [TASK_EXTENSION_REF],
      attributes: { [TASK_ATTR.due]: due, [TASK_ATTR.status]: "open" },
      now: Date.parse(due) + 1,
    })).find((command) => command.text === "1/2(木)");
    expect(overdue?.style.fill).toBe(DEFAULT_THEME.states.error.ink);
    expect(textsOf({ text: "調査" })).toContain("期限なし");
    expect(textsOf({ text: "題名", fieldsOpen: true })).toEqual(["題名"]);
  });

  it("writes a control value back and leaves an unchanged or invalid value alone", () => {
    expect(painter.writeField!(TASK_ATTR.status, "done", "open")).toBe("done");
    expect(painter.writeField!(TASK_ATTR.status, "nope", undefined)).toBe("open");
    expect(painter.writeField!(TASK_ATTR.due, "", dueFromLocalDate("2026-12-11"))).toBeNull();
    expect(painter.writeField!(TASK_ATTR.due, "2026-02-31", "keep")).toBe("keep");
    expect(painter.writeField!(TASK_ATTR.due, "2026-12-11", undefined)).toBe(dueFromLocalDate("2026-12-11"));
    expect(painter.writeField!(TASK_ATTR.assignee, "[]", '["ag"]')).toBeNull();
    expect(painter.writeField!(TASK_ATTR.assignee, '["ag"]', undefined)).toBe('["ag"]');
    expect(painter.writeField!(TASK_ATTR.assignee, "ag", undefined)).toBeNull();
    expect(painter.writeField!(TASK_ATTR.priority, "", "3")).toBeNull();
    expect(painter.writeField!(TASK_ATTR.priority, "1.5", "3")).toBe("3");
    expect(painter.writeField!(TASK_ATTR.doneCondition, "  ", "残")).toBeNull();
    expect(painter.writeField!(TASK_ATTR.doneCondition, "届く", undefined)).toBe("届く");
  });
});

describe("field hits and the field column", () => {
  it("finds the form mark, then a field, then the part on top", () => {
    const toggle = { nodeId: "n", x: 310, y: 19, w: 12, h: 12 };
    const field = { nodeId: "row", key: TASK_ATTR.due, x: 100, y: 26, w: 72, h: 18, owner: "n" };
    const row = { nodeId: "n", x: 0, y: 0, w: 330, h: 50, act: { kind: "reveal", nodeId: "row" } } as DirectPart;
    const place = { ...row, x: 200, w: 40, act: { kind: "reveal", nodeId: "place" } } as DirectPart;
    const at = (x: number, y: number) => hitTestPainted({ x, y }, [toggle], [field], [row, place]);
    expect(at(316, 25)).toEqual({ kind: "toggle-fields", nodeId: "n" });
    expect(at(110, 30)).toEqual({ kind: "field", nodeId: "row", key: TASK_ATTR.due, owner: "n" });
    expect(at(20, 20)).toEqual({ kind: "part", part: row });
    expect(at(210, 20)).toEqual({ kind: "part", part: place });
    expect(at(400, 20)).toBeNull();
  });

  it("ignores Enter while an IME composition is open", () => {
    expect(enterConfirms({ key: "Enter" })).toBe(true);
    expect(enterConfirms({ key: "Enter", isComposing: true })).toBe(false);
    expect(enterConfirms({ key: "Enter", keyCode: 229 })).toBe(false);
    expect(enterConfirms({ key: "b" })).toBe(false);
  });

  it("keeps a lead-free tree identical to itself and clear of a leads key", () => {
    const first = place("right", false);
    const second = place("right", false);
    expect(first.leads).toBeUndefined();
    expect(first).toEqual(second);
  });

  it("places the field column beside the node without covering children or the next subtree", () => {
    for (const direction of ["right", "down", "up", "left"] as const) {
      const placed = place(direction, true);
      const lead = placed.leads?.find((slot) => slot.nodeId === "a");
      expect(lead, direction).toBeTruthy();
      const leadBox = rectOf(lead!);
      const nodes = Object.values(placed.pos).map(rectOf);
      for (const nodeBox of nodes) expect(overlaps(leadBox, nodeBox), direction).toBe(false);
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) expect(overlaps(nodes[i]!, nodes[j]!), direction).toBe(false);
      }
      const card = rectOf(placed.pos.a!);
      const boxes = splitFieldLead(lead!, 5, 0, card);
      expect(boxes).toHaveLength(5);
      // The lines that join the boxes to the card need room.
      const gap = Math.min(...boxes.map((box) => Math.max(card.x - box.x - box.w, box.x - card.x - card.w, card.y - box.y - box.h, box.y - card.y - card.h)));
      expect(gap, direction).toBeGreaterThanOrEqual(14);
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(leadBox.x - 0.01);
        expect(box.y).toBeGreaterThanOrEqual(leadBox.y - 0.01);
        expect(box.x + box.w).toBeLessThanOrEqual(leadBox.x + leadBox.w + 0.01);
        expect(box.y + box.h).toBeLessThanOrEqual(leadBox.y + leadBox.h + 0.01);
      }
    }
  });
});

describe("task Σ", () => {
  it("counts active blockers and descendant status, including the default and nested tasks", () => {
    const nodes: Record<string, TreeNode> = {
      root: node("root", null, ["parent", "other"]),
      parent: task("parent", "root", ["done", "drop", "open", "plain"]),
      done: task("done", "parent", ["grand"], { [TASK_ATTR.status]: "done" }),
      drop: task("drop", "parent", [], { [TASK_ATTR.status]: "dropped" }),
      open: task("open", "parent"),
      plain: node("plain", "parent", []),
      grand: task("grand", "done", [], { [TASK_ATTR.status]: "done" }),
      other: task("other", "root", [], { [TASK_ATTR.status]: "open" }),
      blocker: task("blocker", "root", [], { [TASK_ATTR.status]: "in_progress" }),
      finished: task("finished", "root", [], { [TASK_ATTR.status]: "done" }),
      stranger: node("stranger", "root", []),
    };
    nodes.root!.children = ["parent", "other", "blocker", "finished", "stranger"];
    const state = {
      rootId: "root",
      nodes,
      links: {
        live: { id: "live", sourceNodeId: "blocker", targetNodeId: "parent", relationType: "m3e:blocks" },
        done: { id: "done", sourceNodeId: "finished", targetNodeId: "parent", relationType: "m3e:blocks" },
        stranger: { id: "stranger", sourceNodeId: "stranger", targetNodeId: "parent", relationType: "m3e:blocks" },
        outward: { id: "outward", sourceNodeId: "parent", targetNodeId: "other", relationType: "m3e:blocks" },
      },
    } as AppState;
    const ctx = new SigmaContext(BUILTIN_SIGMA_TYPES);
    expect(evaluateDerived(state, ctx, "parent")[TASK_SIGMA.waiting]).toEqual({ value: 1, n: 1, missing: 0 });
    const progress = evaluateDerived(state, ctx, "parent")[TASK_SIGMA.byStatus];
    expect(progress?.n).toBe(4);
    expect(progress?.value).toEqual({ done: 2, dropped: 1, open: 1 });
    expect(evaluateDerived(state, ctx, "plain")[TASK_SIGMA.byStatus]).toBeUndefined();
  });
});

describe("card form targets", () => {
  it("does not offer a click on a field the card draws nothing for, but keeps it in the field tree", () => {
    const painter = resolvePainter({ extensions: [`${TASK_EXTENSION}@1`], isRoot: false, surface: "tree" });
    const regions = painter.fields!(emptyPaintInput({ extensions: [`${TASK_EXTENSION}@1`], attributes: {} }));
    const nodes = [{ id: "a", surface: "tree" as const, fontSize: 12, visual: { x: 0, y: 0, w: 330, h: 50 } }];
    const closed = layoutFieldHits({ nodes, leads: undefined, regionsFor: () => regions, fieldsOpen: () => false });
    expect(closed.fields.filter((field) => field.unpainted).map((field) => field.key)).toEqual([TASK_ATTR.doneCondition]);
    const lead = { nodeId: "a", x: 338, y: 25, w: 206, h: 154 };
    const open = layoutFieldHits({ nodes, leads: [lead], regionsFor: () => regions, fieldsOpen: () => true });
    expect(open.fields).toHaveLength(5);
    expect(open.fields.some((field) => field.unpainted)).toBe(false);
  });
});
