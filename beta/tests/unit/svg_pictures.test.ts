// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RetainedSvgScene } from "../../src/browser/incremental_scene";
import { resetImageCache } from "../../src/rendering/image_bitmaps";
import { imageCommand, paintStyle, textCommand } from "../../src/rendering/paint_factory";
import { paintSvg } from "../../src/rendering/paint_svg";
import { SvgPictures } from "../../src/rendering/svg_pictures";
import type { SvgBox } from "../../src/rendering/svg_viewport";

// The pictures of the surfaces whose scene is still SVG: which are asked for, and what shows meanwhile.

const blob = (digit: string) => `/api/blobs/${digit.repeat(64)}`;
const THUMB = blob("b"), FULL = blob("a"), OTHER = blob("c");
const held = new Map<string, { width: number; height: number }>();
let asked: string[] = [];
let release: () => void = () => {};
let zoom = 1;

beforeEach(() => {
  held.clear();
  held.set(THUMB, { width: 480, height: 360 }).set(FULL, { width: 2400, height: 1800 }).set(OTHER, { width: 100, height: 75 });
  asked = [];
  zoom = 1;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  release();
  vi.stubGlobal("fetch", async (key: string) => {
    asked.push(key);
    await gate;
    const size = held.get(key);
    return size ? { ok: true, status: 200, blob: async () => ({ ...size }) } : { ok: false, status: 404 };
  });
  vi.stubGlobal("createImageBitmap", async (source: object) => ({ ...source, close: () => {} }));
});
afterEach(() => { resetImageCache(); vi.unstubAllGlobals(); document.body.replaceChildren(); });

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const words = (word: string) => [textCommand(word, 0, 20, 12, paintStyle({ fill: "#555" }))];
const markup = (y: number, name = "主翼", imageKey = THUMB, fullKey = FULL) =>
  `<rect class="node-hit" data-node-id="n" x="0" y="${y}" width="240" height="180" /><svg data-painted-node="n" x="0" y="${y}" width="240" height="180">`
  + paintSvg([{ ...imageCommand(imageKey, 0, 0, 240, 180, "rect"), fullKey: fullKey || undefined, fit: "contain", pending: words("読み込み中"), missing: words("画像なし") }, textCommand(name, 0, 170, 12, paintStyle())])
  + "</svg>";

function scene(parts: Array<[string, string]>, boxes: Record<string, SvgBox>) {
  const root = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  document.body.append(root);
  const pictures = new SvgPictures(root, () => zoom);
  const retained = new RetainedSvgScene<SvgBox>(() => pictures.refresh());
  retained.update(root, parts);
  // Every fragment is in the document until the viewport is known. Nothing may be asked for yet.
  retained.refreshViewport({ x: 0, y: 0, width: 400, height: 400 });
  expect(asked).toEqual([]);
  retained.virtualize(root, { x: 0, y: 0, width: 400, height: 400 }, (key) => boxes[key]);
  const shown = (key: string) => {
    const picture = retained.element(key)!.querySelector(".painted-picture")!;
    return [picture.getAttribute("data-state"), picture.querySelector("image")!.getAttribute("href")];
  };
  return { root, retained, pictures, shown };
}
const near = { x: 0, y: 0, width: 240, height: 180 }, far = { x: 0, y: 5000, width: 240, height: 180 };

it("asks for the picture of a node on the screen only, and shows it when it is here", async () => {
  const { retained, shown } = scene([["near", markup(0)], ["far", markup(5000, "桁", OTHER, "")]], { near, far });
  expect(asked).toEqual([THUMB]);
  expect(shown("near")).toEqual(["loading", null]);
  await settle();
  expect(shown("near")).toEqual(["ready", THUMB]);
  expect(asked).toEqual([THUMB]);
  retained.refreshViewport({ x: 0, y: 4900, width: 400, height: 400 });
  expect(asked).toEqual([THUMB, OTHER]);
  await settle();
  expect(shown("far")).toEqual(["ready", OTHER]);
});

it("keeps the thumbnail until the original for a closer look is here", async () => {
  const { retained, shown } = scene([["near", markup(0)]], { near });
  await settle();
  zoom = 3;
  retained.refreshViewport();
  expect(asked).toEqual([THUMB, FULL]);
  expect(shown("near")).toEqual(["ready", THUMB]);
  await settle();
  expect(shown("near")).toEqual(["ready", FULL]);
  zoom = 1;
  retained.refreshViewport();
  expect(shown("near")).toEqual(["ready", THUMB]);
});

it("falls back to the original, and says so when both are gone", async () => {
  held.delete(THUMB);
  const { shown } = scene([["near", markup(0)]], { near });
  await settle(); await settle();
  expect(shown("near")).toEqual(["ready", FULL]);
  resetImageCache();
  held.clear();
  document.body.replaceChildren();
  asked = [];
  const gone = scene([["near", markup(0)]], { near });
  await settle(); await settle();
  expect(gone.shown("near")).toEqual(["missing", null]);
});

it("does not take the picture away while its node is drawn again", async () => {
  const { retained, root, shown } = scene([["near", markup(0)]], { near });
  await settle();
  const image = root.querySelector("image")!;
  // An address that is taken away and put back would load again, and the frame would be empty for a moment.
  const touched = new MutationObserver(() => {});
  touched.observe(image, { attributeFilter: ["href"] });
  retained.patch("near", markup(0, "右の主翼"));
  expect(shown("near")).toEqual(["ready", THUMB]);
  expect(root.querySelector("image")).toBe(image);
  expect(root.textContent).toContain("右の主翼");
  // A frame that comes in front of the content leaves it in place too, and so does a whole render.
  const framed = markup(0, "右の主翼").replace("<svg", '<rect class="node-visual-box selected" data-node-id="n" x="0" y="0" width="240" height="180" /><svg');
  retained.patch("near", framed);
  expect(root.querySelector("image")).toBe(image);
  retained.update(root, [["near", markup(20, "右の主翼")]]);
  retained.virtualize(root, { x: 0, y: 0, width: 400, height: 400 }, () => near);
  expect(shown("near")).toEqual(["ready", THUMB]);
  expect(touched.takeRecords()).toEqual([]);
  // Another picture starts from its own frame.
  retained.patch("near", markup(20, "右の主翼", OTHER, ""));
  expect(shown("near")).toEqual(["loading", null]);
  await settle();
  expect(shown("near")).toEqual(["ready", OTHER]);
});
