import { mermaidSource } from "../rendering/diagram_paint";
import type { DirectNode } from "../rendering/direct_types";
import { requestImage } from "../rendering/image_bitmaps";

// Render only fenced diagrams, in an image context. Never inject SVG markup into the document.
const cache = new Map<string, string | null>();
export function prepareDiagram(node: DirectNode, refresh: () => void) {
  if (node.visual.h < 90 || node.agent || node.table || node.extensions.length) return;
  const source = mermaidSource(node.body);
  if (!source || source.length > 16000) return;
  const { surface, ink } = node.theme;
  const key = surface + source;
  if (cache.has(key)) {
    node.diagram = cache.get(key) || undefined;
    if (node.diagram) requestImage(node.diagram);
    return;
  }
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(key, null);
  void import("beautiful-mermaid")
    .then(({ renderMermaidSVG }) => {
      const svg = renderMermaidSVG(source, { bg: surface, fg: ink });
      if (!cache.has(key)) return;
      cache.set(key, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
      refresh();
    })
    .catch(() => {
      /* The original label and Markdown preview remain available. */
    });
}
