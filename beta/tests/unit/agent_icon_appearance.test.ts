import { expect, test } from "vitest";
import { emptyPaintInput, resolvePainter } from "../../src/rendering/node_draw_registry";
import { AGENT_ICON_EXTENSION_DEF, AGENT_ICON_EXTENSION_NAME as name } from "../../src/rendering/agent_icon";
import { buildDirectScene, type DirectSceneRequest } from "../../src/rendering/direct_scene";
import { hitTestDirect } from "../../src/rendering/scene_hit";
import { DEFAULT_THEME } from "../../src/rendering/paint_factory";

const extensions = [name + "@1"];
const painter = resolvePainter({ extensions, surface: "tree", isRoot: false });
function input(fields: Record<string, unknown>) {
  return emptyPaintInput({ extensions, text: "Ada", height: 48,
    attributes: Object.fromEntries(Object.entries(fields).map(([key, value]) => [name + "/" + key, value])) });
}
const draw = (fields: Record<string, unknown>) => painter.draw(input(fields));

test("the painter reads the registered fields and ignores invalid or absent data", () => {
  expect(painter.attributes).toEqual(AGENT_ICON_EXTENSION_DEF.render?.attributes);
  expect(painter.attributes).toHaveLength(9);
  const base = draw({});
  expect(base.map(c => c.kind)).toEqual(["path", "text"]);
  expect(draw({ state: "finished" })).toEqual(base);
  for (const contextRemaining of [0, -1, 101, NaN, 0.5, "bad"]) {
    expect(draw({ state: "bad", activity: "bad", contextRemaining })).toEqual(base);
  }
  for (const state of ["gone", "retired"]) {
    const commands = draw({ state, avatar: "https://example.org/avatar.png" });
    expect(commands.map(c => c.style.opacity)).toEqual([0.45, 0.45, 1]);
  }
});

test("static marks, initials and context arc stay within the fixed icon", () => {
  for (const [activity, mark] of Object.entries({ working: "▶", waiting: "Ⅱ", ask: "!", question: "?" })) {
    const fields = { state: "running", activity, provider: "anthropic", contextRemaining: 100 };
    const commands = draw(fields);
    expect(commands.filter(c => c.kind === "text").map(c => c.text)).toEqual([mark, "A", "Ada"]);
    expect(painter.measure(input(fields))).toEqual(painter.measure(input({})));
    for (const { bounds: b } of commands.slice(0, -1)) {
      expect(Math.min(b.x, b.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(b.x + b.width, b.y + b.height)).toBeLessThanOrEqual(48);
    }
  }
  for (const amount of [1, 19, 20, 50, 100]) {
    const arc = draw({ contextRemaining: amount })[1]!;
    expect(arc.style.stroke).toBe(amount < 20 ? "#dc3a25" : "#087e92");
    const parts = arc.path!.split(" ");
    const angle = Math.atan2(Number(parts[10]) - 24, Number(parts[9]) - 24);
    expect((angle * 180 / Math.PI - 45 + 360) % 360).toBeCloseTo(2.7 * amount);
    expect(Number(parts[7])).toBe(amount > 100 * 180 / 270 ? 1 : 0);
  }
});

function scene(): DirectSceneRequest {
  const visual = { x: 10, y: 10, w: 100, h: 48 };
  return { surface: "tree", nodes: [{ activity: "ask" }, { state: "running" }, { activity: "question" }, {}].map((fields, i) => ({
    ...input(fields), id: String(i), visual, hit: { ...visual, shape: "rect" }, alias: "none", lock: "none", dropTarget: false,
  })), edges: [], annotations: [], guide: null, groups: [], width: 180, height: 80, theme: DEFAULT_THEME };
}

test("overlapping bodies and hit targets agree on attention, running, then other nodes", () => {
  const request = scene();
  request.nodes[3]!.extensions = [];
  const { snapshot } = buildDirectScene(request);
  expect([...new Set(snapshot.paintScene!.commands.map(c => c.nodeId))]).toEqual(["3", "1", "0", "2"]);
  expect(hitTestDirect(request.nodes, [], [], { x: 20, y: 20 })).toEqual({ kind: "node", nodeId: "2" });
});

test("visible spawn edges alone derive lineage, including removal on the same scene", () => {
  const request = scene();
  const rings = () => {
    const commands = buildDirectScene(request).snapshot.paintScene!.commands;
    return ["0", "1", "2"].map(id => commands.find(c => c.nodeId === id)!.style.stroke);
  };
  const none = DEFAULT_THEME.accent;
  const edge = { id: "first", kind: "graph-link" as const, relationType: "m3e:spawned", sourceNodeId: "0", targetNodeId: "1",
    d: "M 0 0 L 100 100", color: "#333", width: 2 };
  expect(rings()).toEqual([none, none, none]);
  request.edges.push(edge);
  expect(rings()).toEqual(["#ff9d2e", "#9d7bff", none]);
  request.edges.push({ ...edge, id: "second", sourceNodeId: "1", targetNodeId: "2" });
  expect(rings()).toEqual(["#ff9d2e", "#3fd6a0", "#9d7bff"]);
  request.edges[0]!.visible = false;
  expect(rings()).toEqual([none, "#ff9d2e", "#9d7bff"]);
  request.edges.pop();
  expect(rings()).toEqual([none, none, none]);
});
