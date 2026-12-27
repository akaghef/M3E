import { test, expect } from "vitest";
import { advanceGesture, arrowVectors, directionalTarget, firstDrawnTarget } from "../../src/shared/selection_navigation";

const node = (id: string, x: number, y: number, w = 10) => ({ id, visual: { x: x - w / 2, y: y - 5, w, h: 10 } });
const origin = node("start", 0, 0);
test("directional selection scores centres, including the cone boundary, without rounding", () => {
  const right = arrowVectors.ArrowRight!;
  const diagonal = node("diag", 50, -50, 200);
  const side = node("side", 80, 0);
  const outside = node("outside", 10, 11);
  expect(directionalTarget(origin, [origin, diagonal, outside], right, 45, 2)).toBe("diag");
  expect(directionalTarget(origin, [origin, outside, node("back", -1, 0)], right, 45, 2)).toBeNull();
  expect(directionalTarget(origin, [node("far", 1, Math.sqrt(3) + .01)], right, 60, 2)).toBeNull();
  expect(directionalTarget(origin, [outside], right, 60, 2)).toBe("outside");
  expect(directionalTarget(origin, [diagonal, side], right, 45, 2)).toBe("side");
  expect(directionalTarget(origin, [diagonal, side], { x: 3, y: -3 }, 60, 2)).toBe("diag");
  expect(directionalTarget(origin, [node("offset", 20, 17), node("on", 50, 0)], right, 45, 2)).toBe("on");
});

test("gesture sums vectors, cancels reversals and carries the remainder across multiple steps", () => {
  const first = advanceGesture({ x: 0, y: 0 }, { x: 0, y: -40 }, 48);
  expect(first.steps).toBe(0);
  expect(advanceGesture(first.carry, { x: 0, y: 40 }, 48).carry).toEqual({ x: 0, y: 0 });
  const next = advanceGesture(first.carry, { x: 60, y: -40 }, 48);
  expect(next.steps).toBe(2);
  expect(next.carry.x).toBeCloseTo(2.4);
  expect(next.carry.y).toBeCloseTo(-3.2);
});

test("§3.5 an undrawn selection prefers drawn children in sibling order, then drawing order", () => {
  const drawn = new Map([["other", 1], ["second", 2], ["first", 3]]);
  expect(firstDrawnTarget(["hidden", "first", "second"], drawn)).toBe("first");
  expect(firstDrawnTarget(["hidden"], drawn)).toBe("other");
  expect(firstDrawnTarget([], drawn)).toBe("other");
  expect(firstDrawnTarget(["hidden"], new Map())).toBeNull();
});
