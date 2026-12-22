import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasSceneTiles } from "../../src/rendering/canvas_scene_tiles";
import { onImageChange, resetImageCache } from "../../src/rendering/image_bitmaps";
import { imageCommand, paintStyle, placeCommands, textCommand } from "../../src/rendering/paint_factory";
import { WebGLSceneTiles, type PaintCommand } from "../../src/rendering/webgl_scene_tiles";

// What the two tile painters put on the screen for the picture of an image node.

const SIDE = 400;
const THUMB = `/api/blobs/${"b".repeat(64)}`;
const FULL = `/api/blobs/${"a".repeat(64)}`;
/** Pixels of what the server holds. The thumbnail has two pixels for each world unit of a 240 wide frame. */
const held = new Map<string, { width: number; height: number }>();
const asked: string[] = [];
/** What was painted since the last look, in order: the key of a picture, or a text. */
let painted: Array<{ what: string; at: number[] }> = [];
let stop: () => void = () => {};

function context2d(): unknown {
  return new Proxy({} as Record<string, unknown>, {
    get: (target, name: string) => target[name] ?? {
      drawImage: (image: { key?: string }, ...at: number[]) => { if (image.key) painted.push({ what: image.key, at }); },
      fillText: (what: string) => { painted.push({ what, at: [] }); },
      measureText: () => ({ width: 10 }),
    }[name] ?? (() => {}),
  });
}

function painter(kind: "webgl" | "canvas") {
  const camera = { x: 0, y: 0, zoom: 1 };
  if (kind === "canvas") {
    const canvas = { width: 0, height: 0, getContext: () => context2d(), getBoundingClientRect: () => ({ width: SIDE, height: SIDE }) };
    const tiles = new CanvasSceneTiles(canvas as unknown as HTMLCanvasElement);
    tiles.resize();
    stop = onImageChange((key) => tiles.invalidateImage(key));
    return {
      show: (commands: PaintCommand[]) => tiles.setScene({ commands }),
      look: (x: number, y: number, zoom: number) => tiles.setCamera({ x, y, zoom }),
    };
  }
  const gl = new Proxy({}, { get: (_target, name) => name === "createTexture" ? () => ({}) : () => {} });
  const tiles = new WebGLSceneTiles(gl as WebGL2RenderingContext);
  const draw = () => { tiles.refine(camera, 1); tiles.draw(camera, SIDE, SIDE, 1, () => {}); };
  stop = onImageChange((key) => { tiles.invalidateImage(key); draw(); });
  return {
    show: (commands: PaintCommand[]) => { tiles.setScene({ commands }); draw(); },
    look: (x: number, y: number, zoom: number) => { Object.assign(camera, { x, y, zoom }); draw(); },
  };
}

function picture(x: number, y: number, extra: Partial<PaintCommand> = {}): PaintCommand {
  const words = (word: string) => [textCommand(word, 0, 20, 12, paintStyle({ fill: "#555" }))];
  return placeCommands([{
    ...imageCommand(THUMB, 0, 0, 240, 180, "rect"), fullKey: FULL, fit: "contain", pending: words("読み込み中"), missing: words("画像なし"), ...extra,
  }], x, y, "picture")[0]!;
}
const label = (text: string, x: number, y: number) => placeCommands([textCommand(text, 0, 12, 12, paintStyle({ fill: "#222" }))], x, y, text)[0]!;

/** What was painted since the last call. A tile border may paint one thing twice. */
function seen(): string[] {
  const list = [...new Set(painted.map((item) => item.what))];
  painted = [];
  return list;
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  held.clear();
  held.set(THUMB, { width: 480, height: 360 }).set(FULL, { width: 2400, height: 1800 });
  asked.length = 0;
  painted = [];
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: context2d }) });
  vi.stubGlobal("Path2D", class {});
  vi.stubGlobal("fetch", async (key: string) => {
    asked.push(key);
    const size = held.get(key);
    return size ? { ok: true, status: 200, blob: async () => ({ ...size, key }) } : { ok: false, status: 404 };
  });
  vi.stubGlobal("createImageBitmap", async (blob: object) => ({ ...blob, close: () => {} }));
});
afterEach(() => {
  stop();
  resetImageCache();
  vi.unstubAllGlobals();
});

describe.each(["webgl", "canvas"] as const)("the picture on the %s tiles", (kind) => {
  it("is empty until the thumbnail is here, and then only the tiles that show it are painted again", async () => {
    const tiles = painter(kind);
    // At this zoom a tile covers 1024 world units and the screen 1333, so the label has a tile of its own.
    tiles.look(0, 0, 0.3);
    seen();
    tiles.show([picture(20, 20), label("遠くの node", 1200, 1200)]);
    expect(seen()).toEqual(["読み込み中", "遠くの node"]);
    await settle();
    expect(seen()).toEqual([THUMB]);
    expect(asked).toEqual([THUMB]);
  });

  it("is the original where the pixels of the thumbnail are not enough", async () => {
    const tiles = painter(kind);
    tiles.show([picture(20, 20)]);
    await settle();
    tiles.look(0, 0, 2);
    // One pixel of the thumbnail on one pixel of the screen.
    expect(asked).toEqual([THUMB]);
    seen();
    tiles.look(0, 0, 2.5);
    expect(asked).toEqual([THUMB, FULL]);
    // Until the original is here, the thumbnail stays.
    expect(seen()).toEqual([THUMB]);
    await settle();
    expect(seen()).toEqual([FULL]);
  });

  it("is not asked for outside the screen", async () => {
    const tiles = painter(kind);
    tiles.show([picture(5000, 5000)]);
    await settle();
    expect(asked).toEqual([]);
    tiles.look(-4900, -4900, 1);
    await settle();
    expect(asked).toEqual([THUMB]);
  });

  it("falls back to the original when the thumbnail is gone, and says so when both are", async () => {
    held.delete(THUMB);
    const tiles = painter(kind);
    tiles.show([picture(20, 20)]);
    await settle();
    expect(seen()).toEqual(["読み込み中", FULL]);

    resetImageCache();
    held.clear();
    asked.length = 0;
    tiles.show([picture(20, 20, { opacity: 1 } as never)]);
    await settle();
    expect(seen().at(-1)).toBe("画像なし");
    expect(asked).toEqual([THUMB, FULL]);
  });

  it("keeps the thumbnail when the original is gone", async () => {
    held.delete(FULL);
    const tiles = painter(kind);
    tiles.look(0, 0, 4);
    tiles.show([picture(20, 20)]);
    await settle();
    expect(seen().at(-1)).toBe(THUMB);
    expect(asked).toEqual([THUMB, FULL]);
  });

  it("keeps its proportions in the frame, and fills a frame that asks for it", async () => {
    held.set(THUMB, { width: 960, height: 240 });
    const tiles = painter(kind);
    tiles.show([picture(20, 20)]);
    await settle();
    expect(painted.at(-1)!.at.map(Math.round)).toEqual([0, 0, 960, 240, 0, 60, 240, 60]);
    painted = [];
    tiles.show([picture(20, 20, { fit: "cover" })]);
    expect(painted.at(-1)!.at.map(Math.round)).toEqual([320, 0, 320, 240, 0, 0, 240, 180]);
  });
});
