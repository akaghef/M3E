type Box = { x: number; y: number; w: number; h: number };

/** Closest vertical placement that leaves the portraits and their names visible. */
export function clearNetworkLabel(label: Box, nodes: Box[]): number {
  const gap = 5;
  const ranges = nodes.filter(n => n.x < label.x + label.w + gap && n.x + n.w + gap > label.x)
    .map(n => ({top: n.y - label.h - gap, bottom: n.y + n.h + gap}))
    .sort((a,b) => a.top - b.top);
  let below = label.y, above = label.y;
  for (const r of ranges) if (r.top < below && below < r.bottom) below = r.bottom;
  for (const r of ranges.reverse()) if (r.top < above && above < r.bottom) above = r.top;
  return label.y - above <= below - label.y ? above - label.y : below - label.y;
}
