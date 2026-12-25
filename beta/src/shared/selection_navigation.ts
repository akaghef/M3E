interface Point { x: number; y: number }
interface Candidate { id: string; visual: Point & { w: number; h: number } }

export const arrowVectors: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};

/** Without a painted origin, enter the drawing in sibling order (§3.5). */
export function firstDrawnTarget(children: readonly string[], drawn: ReadonlyMap<string, unknown>): string | null {
  return children.find(id => drawn.has(id)) ?? drawn.keys().next().value ?? null;
}

/** Uniform camera scale multiplies all scores equally. Use world centres
 * and keep the gesture threshold in screen pixels. */
export function directionalTarget(origin: Candidate | undefined, candidates: Iterable<Candidate>,
  direction: Point, coneDegrees: number, weight: number): string | null {
  const length = Math.hypot(direction.x, direction.y);
  if (!origin || !length) return null;
  const ux = direction.x / length, uy = direction.y / length;
  const slope = Math.tan(coneDegrees * Math.PI / 180);
  const o = origin.visual;
  let best = Infinity, target: string | null = null;
  for (const { id, visual: p } of candidates) {
    if (id === origin.id) continue;
    const x = p.x - o.x + (p.w - o.w) / 2, y = p.y - o.y + (p.h - o.h) / 2;
    const a = x * ux + y * uy, b = Math.abs(x * uy - y * ux);
    if (a <= 0 || b > a * slope + 1e-9) continue;
    const score = a + weight * b;
    if (score < best) { best = score; target = id; }
  }
  return target;
}

/** Preserve the direction of the accumulated vector and carry its remainder. */
export function advanceGesture(carry: Point, delta: Point, step: number) {
  const x = carry.x + delta.x, y = carry.y + delta.y;
  const length = Math.hypot(x, y);
  const steps = Math.floor(length / step);
  const fraction = length ? (length - steps * step) / length : 0;
  return { direction: { x, y }, steps, carry: { x: x * fraction, y: y * fraction } };
}
