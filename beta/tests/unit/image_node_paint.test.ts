import { describe, expect, it } from "vitest";
import "../../src/rendering/direct_scene";
import { emptyPaintInput, ownDrawing, ownLabelBox, ownNodeMeasure, resolvePainter, type NodePaintInput } from "../../src/rendering/node_draw_registry";
import { DEFAULT_THEME, setLabelMeasurer } from "../../src/rendering/paint_factory";
import type { PaintCommand } from "../../src/rendering/webgl_scene_tiles";
import { blobUrl, type BlobRef } from "../../src/shared/blob_ref";
import { writeImage, type ImageMeta } from "../../src/shared/image_node";

setLabelMeasurer((text, fontSize) => [...text].length * fontSize);

const ref = (digit: string) => `sha256:${digit.repeat(64)}` as BlobRef;
const FULL = blobUrl(ref("a"));
const THUMB = blobUrl(ref("b"));
const WIDE: ImageMeta = { blob: ref("a"), width: 1200, height: 900, mime: "image/png", thumb: ref("b") };

function imageNode(partial: Partial<NodePaintInput> = {}, meta: ImageMeta | null = WIDE): NodePaintInput {
  const node = { extensions: [] as string[], attributes: {} as Record<string, string>, nodeType: "text" };
  if (meta) writeImage(node, meta);
  return emptyPaintInput({ text: "主翼", fontSize: 44, ...partial, ...node, attributes: { ...node.attributes, ...partial.attributes } });
}
function drawn(input: NodePaintInput): PaintCommand[] {
  const size = ownNodeMeasure(input, { direct: true });
  return resolvePainter(input).draw({ ...input, width: size?.w ?? input.width, height: size?.h ?? input.height });
}
const picture = (commands: PaintCommand[]) => commands.find((command) => command.kind === "image")!;
const texts = (commands: PaintCommand[] | undefined) => (commands ?? []).filter((command) => command.kind === "text").map((command) => command.text);
/** Where a command is painted in the node's own coordinates. */
const top = (command: PaintCommand) => command.matrix[5] + (command.y ?? 0);

describe("an image node on Tree", () => {
  it("is a card with the thumbnail to begin with, the original for a closer look, and the name below", () => {
    const input = imageNode();
    const size = ownNodeMeasure(input, { direct: true })!;
    expect(size.w).toBe(240 + 16);
    const commands = drawn(input);
    const image = picture(commands);
    expect(image).toMatchObject({ imageKey: THUMB, fullKey: FULL, fit: "contain", imageW: 240, imageH: 180 });
    expect(texts(commands)).toEqual(["主翼"]);
    const name = commands.find((command) => command.kind === "text")!;
    expect(top(name)).toBeGreaterThan(top(image) + 180);
    expect(top(name)).toBeLessThan(size.h);
  });

  it("asks for the original alone when there is no thumbnail", () => {
    const image = picture(drawn(imageNode({}, { ...WIDE, thumb: undefined })));
    expect(image.imageKey).toBe(FULL);
    expect(image.fullKey).toBeUndefined();
  });

  it.each([
    ["wide", 1200, 300, 240, 60], ["tall", 300, 1200, 45, 180], ["small", 120, 90, 120, 90], ["tiny", 8, 8, 8, 8],
  ])("keeps the proportions of a %s picture and never enlarges it", (_kind, width, height, w, h) => {
    const input = imageNode({}, { ...WIDE, width, height });
    const commands = drawn(input);
    const { imageW, imageH, x, bounds } = picture(commands);
    expect([imageW, imageH]).toEqual([w, h]);
    // The frame of a tiny picture is 40 by 30, and the picture stands in its middle.
    expect(bounds.width).toBe(Math.max(40, w));
    expect(bounds.height).toBe(Math.max(30, h));
    expect(x! + w / 2).toBeCloseTo(ownNodeMeasure(input, { direct: true })!.w / 2);
  });

  it("wraps the name at the width of the picture and cuts it after four lines", () => {
    const input = imageNode({ text: "とても長い名前".repeat(20) });
    const lines = texts(drawn(input));
    expect(lines).toHaveLength(4);
    expect(lines[3]).toMatch(/…$/);
    for (const line of lines) expect([...line!].length * 26).toBeLessThanOrEqual(240);
    expect(ownNodeMeasure(input, { direct: true })!.w).toBe(240 + 16);
  });

  it("gives the name of a narrow picture nine characters in a line", () => {
    const lines = texts(drawn(imageNode({ text: "一二三四五六七八九十" }, { ...WIDE, width: 300, height: 1200 })));
    expect(lines).toEqual(["一二三四五六七八九", "十"]);
  });

  it("has no line and no gap for an empty name", () => {
    const named = ownNodeMeasure(imageNode(), { direct: true })!;
    const unnamed = imageNode({ text: " " });
    expect(texts(drawn(unnamed))).toEqual([]);
    expect(ownNodeMeasure(unnamed, { direct: true })!.h).toBeLessThan(named.h - 26);
  });

  it("says so in the frame when the picture is not to be had, and only shows the frame while it loads", () => {
    const image = picture(drawn(imageNode()));
    expect(texts(image.missing)).toEqual(["画像なし"]);
    expect(texts(image.pending)).toEqual([]);
    expect(image.pending).toHaveLength(1);
  });

  it("keeps a place and a name when its fields do not hold", () => {
    const input = imageNode({ attributes: { "m3e:nodeType:image/width": "wide" } });
    const commands = drawn(input);
    expect(commands.some((command) => command.kind === "image")).toBe(false);
    expect(texts(commands)).toEqual(["画像なし", "主翼"]);
  });

  it("takes the colours, the dashed border and the selection of a plain node", () => {
    const card = (partial: Partial<NodePaintInput>) => drawn(imageNode(partial))[0]!.style;
    expect(card({ attributes: { "m3e:bg": "#fff3c4", "m3e:border": "#c60", "m3e:border-style": "dashed" } }))
      .toMatchObject({ fill: "#fff3c4", stroke: "#c60", dash: [8, 5] });
    const plain = card({}), selected = card({ selected: true, primary: true });
    expect(selected.stroke).not.toBe(plain.stroke);
    expect(selected.width).toBeGreaterThan(plain.width);
    const name = (partial: Partial<NodePaintInput>) => drawn(imageNode(partial)).find((command) => command.kind === "text")!;
    expect(name({ attributes: { "m3e:color": "#a30" } }).style.fill).toBe("#a30");
    expect(name({ selected: true, primary: true }).decoration).toBe("underline");
  });

  it("is light with a dark name in every colour theme, selected or not", () => {
    const theme = { ...DEFAULT_THEME, label: "#f8fafc", accentSoft: "rgba(124,58,237,0.28)", accent: "#a78bfa" };
    for (const selected of [false, true]) {
      const [light, dark] = [drawn(imageNode({ selected })), drawn(imageNode({ selected, theme }))];
      expect(dark[0]!.style.fill).toBe(light[0]!.style.fill);
      expect(dark.find((command) => command.kind === "text")!.style.fill).toBe(light.find((command) => command.kind === "text")!.style.fill);
    }
    expect(drawn(imageNode({ selected: true, theme }))[0]!.style.stroke).toBe("#a78bfa");
  });

  it("keeps the card and the picture on the screen while the name is edited over it", () => {
    const input = imageNode({ text: "名前" });
    const [card, image, name] = drawn(input);
    expect([card!.editorBody, image!.editorBody]).toEqual([false, false]);
    expect(name!.editorBody).not.toBe(false);
    const box = ownLabelBox(input)!;
    const { w } = ownNodeMeasure(input, { direct: true })!;
    expect(box.x + box.w / 2).toBeCloseTo(w / 2);
    expect(box.fontSize).toBe(name!.fontSize);
    expect(box.y).toBeLessThan(top(name!));
    expect(box.y + box.lineHeight).toBeGreaterThan(top(name!));
  });
});

describe("an image node on the other surfaces", () => {
  it("is the shared disc with the picture in it on Disperse", () => {
    const input = imageNode({ surface: "scatter", fontSize: 16, width: 48, height: 48 });
    expect(ownNodeMeasure(input, { direct: true })).toBeNull();
    expect(ownLabelBox(input)).toBeNull();
    const commands = drawn(input);
    expect(picture(commands)).toMatchObject({ imageKey: THUMB, fullKey: FULL, clip: "circle", fit: "cover", imageW: 42, imageH: 42 });
    expect(texts(picture(commands).missing)).toEqual(["画像", "なし"]);
    const plain = drawn(emptyPaintInput({ text: "主翼", surface: "scatter", fontSize: 16, width: 48, height: 48 }));
    expect(commands.filter((command) => command.kind !== "image")).toEqual(plain);
  });

  it("is the same card at half the size where labels have 13 pixels", () => {
    const small = imageNode({ fontSize: 13 }), large = imageNode();
    // These surfaces still draw SVG. They measure without `direct`.
    const [size, full] = [ownNodeMeasure(small)!, ownNodeMeasure(large)!];
    expect(size.w).toBe(full.w / 2);
    expect(size.h).toBeCloseTo(full.h / 2, 0);
    const commands = ownDrawing({ ...small, width: size.w, height: size.h })!;
    expect(picture(commands)).toMatchObject({ imageKey: THUMB, fullKey: FULL, imageW: 120, imageH: 90 });
    expect(picture(commands).missing!.find((command) => command.kind === "text")!.fontSize).toBe(10);
    expect(commands.find((command) => command.kind === "text")!.fontSize).toBe(13);
    // A picture that fills its frame on Tree fills it here too.
    expect(picture(drawn(imageNode({ fontSize: 13 }, { ...WIDE, width: 100, height: 80 })))).toMatchObject({ imageW: 50, imageH: 40 });
  });

  it("is drawn by its extension only as a box, and nothing else is", () => {
    expect(ownDrawing(imageNode({ surface: "scatter" }))).toBeNull();
    expect(ownDrawing(imageNode({ nodeType: "image" }, null))).toBeNull();
    const alias = { ...imageNode(), nodeType: "alias" };
    expect(ownDrawing(alias)).toBeNull();
    expect(resolvePainter(alias).key).toBe("alias");
    // The formula of a node is plain content, drawn by each surface in its own way.
    expect(ownDrawing(emptyPaintInput({ text: "$x^2$", latex: true }))).toBeNull();
  });

  it("is plain text when it has the node type without the extension", () => {
    expect(resolvePainter(imageNode({ nodeType: "image" }, null)).key).toBe("text");
  });
});
