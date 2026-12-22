import { describe, expect, it } from "vitest";
import { imageCommand, paintStyle, pathCommand, placeCommands, textCommand } from "../../src/rendering/paint_factory";
import { paintSvg } from "../../src/rendering/paint_svg";

const box = { x: 0, y: 0, width: 10, height: 10 };

describe("paint commands as SVG", () => {
  it("write the colours and lengths into the style, and only what differs from the default", () => {
    const [plain, dashed] = [paintStyle({ fill: "#fff" }), paintStyle({ fill: "none", stroke: "#c60", width: 2, opacity: 0.5, strokeOpacity: 0.5, dash: [8, 5], strokeFirst: true })];
    expect(paintSvg([pathCommand("M 0 0 H 10", plain, box, { editorBody: false })])).toBe('<path d="M 0 0 H 10" style="fill:#fff;stroke:none" />');
    expect(paintSvg([pathCommand("M 0 0 H 10", dashed, box)])).toBe('<path class="editor-body" d="M 0 0 H 10" style="'
      + 'fill:none;fill-opacity:0.5;stroke:#c60;stroke-width:2px;stroke-linecap:round;stroke-linejoin:round;stroke-opacity:0.25;stroke-dasharray:8 5;stroke-dashoffset:0;paint-order:stroke" />');
  });

  it("put a text where the canvas puts it, and never read a name as markup", () => {
    const [name] = placeCommands([textCommand('<b>"主翼" & 桁</b>', 4, 12.5, 13, paintStyle({ fill: "#222" }), { font: '450 13px "Segoe UI", sans-serif', decoration: "underline" })], 10, 0.25);
    expect(paintSvg([name!])).toBe('<text class="editor-body" transform="matrix(1 0 0 1 10 0.25)" x="4" y="12.5" '
      + 'style="fill:#222;stroke:none;font:450 13px &quot;Segoe UI&quot;, sans-serif;white-space:pre;text-decoration:underline">&lt;b&gt;&quot;主翼&quot; &amp; 桁&lt;/b&gt;</text>');
  });

  it("hold a picture with what stands for it, and no address to load yet", () => {
    const words = (word: string) => [textCommand(word, 0, 0, 10, paintStyle({ fill: "#666" }))];
    const picture = { ...imageCommand("/api/blobs/b", 1, 2, 120, 90, "circle"), fullKey: "/api/blobs/a", fit: "cover" as const, pending: words("読み込み中"), missing: words("画像なし"), editorBody: false };
    const svg = paintSvg([picture]);
    expect(svg).toContain('<g class="painted-picture" data-picture="/api/blobs/b" data-full="/api/blobs/a" data-state="loading"><g class="picture-pending"><text');
    expect(svg).toContain(">読み込み中</text></g><g class=\"picture-missing\"><text");
    expect(svg.endsWith('<image x="1" y="2" width="120" height="90" preserveAspectRatio="xMidYMid slice" style="clip-path:circle(closest-side)" /></g>')).toBe(true);
    expect(svg).not.toContain("href");
    expect(paintSvg([{ ...picture, fullKey: undefined, fit: undefined, clip: "rect" }])).toMatch(/data-picture="\/api\/blobs\/b" data-state="loading">.*preserveAspectRatio="none" \/><\/g>$/);
  });
});
