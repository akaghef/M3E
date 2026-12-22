// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectImageInput, type ImageInputHost, type NamedImage } from "../../src/browser/image_input";
import { MAX_BLOB_BYTES } from "../../src/shared/blob_ref";
import { IMAGE_EXTENSION_REF, type ImageMeta } from "../../src/shared/image_node";
import type { TreeNode } from "../../src/shared/types";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const ref = (digit: string) => `sha256:${digit.repeat(64)}` as const;
const image = (digit: string, thumb = false): ImageMeta => ({ blob: ref(digit), width: 640, height: 480, mime: "image/png", ...(thumb ? { thumb: ref("f") } : {}) });
const png = (name: string, type = "image/png") => new File([PNG], name, { type });

let nodes: Record<string, TreeNode>;
let events: string[];
let statuses: Array<{ text: string; isError: boolean; holdMs?: number }>;
let added: Array<{ parentId: string; images: readonly NamedImage[]; select: boolean; scopeId: string }>;
let replaced: Array<{ id: string; image: ImageMeta }>;
let under: string | null, selected: string, scope: string, cut: boolean, writable: boolean;
let input: ReturnType<typeof connectImageInput>;
let board: HTMLElement, panel: HTMLElement;
let answer: (file: File) => Promise<Response> | Response;
let sent: Array<{ url: string; type: string; file: File }>;
const disconnect: Array<() => void> = [];

const node = (id: string, extra: Partial<TreeNode> = {}): TreeNode =>
  ({ id, parentId: "root", children: [], text: id, collapsed: false, details: "", note: "", attributes: {}, link: "", ...extra });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const last = () => statuses.at(-1)!;

beforeEach(() => {
  document.body.innerHTML = '<div id="board" tabindex="0"><span id="inside"></span></div><div id="panel"></div>';
  board = document.getElementById("board")!;
  panel = document.getElementById("panel")!;
  nodes = { root: node("root", { parentId: null }), wing: node("wing"), hub: node("hub", { nodeType: "image", extensions: [IMAGE_EXTENSION_REF] }), other: node("other", { nodeType: "alias" }) };
  events = []; statuses = []; added = []; replaced = []; sent = [];
  under = null; selected = "wing"; scope = "root"; cut = false; writable = true;
  answer = (file) => json(200, { ok: true, bytes: file.size, ...image("a", true) });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: { headers: Record<string, string>; body: File }) => {
    sent.push({ url, type: init.headers["Content-Type"]!, file: init.body });
    return answer(init.body);
  }));
  // Every test connects its own host, so the listeners of the one before must go.
  for (const target of [window, document]) {
    const listen = target.addEventListener.bind(target) as Window["addEventListener"];
    vi.spyOn(target, "addEventListener").mockImplementation((type: string, listener: any, options?: any) => {
      listen(type, listener, options);
      disconnect.push(() => target.removeEventListener(type, listener, options));
    });
  }
  const host: ImageInputHost = {
    board, node: (id) => nodes[id], nodeAt: () => under, receiver: () => selected, selected: () => selected, scope: () => scope,
    writable: () => writable, refuseReadOnly: () => { events.push("read-only"); }, markReceiver: (id) => { events.push(`mark ${id}`); },
    add: (parentId, images, place) => { added.push({ parentId, images, ...place }); }, replace: (id, picture) => { replaced.push({ id, image: picture }); },
    cutWaits: () => cut, pasteNodes: () => { events.push("paste nodes"); },
    status: (text, isError = false, holdMs) => { statuses.push({ text, isError, holdMs }); },
  };
  input = connectImageInput(host);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const remove of disconnect.splice(0)) remove();
});

function drag(type: string, files: File[], target: EventTarget = document.getElementById("inside")!, types = ["Files"]) {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent & { dataTransfer: { dropEffect: string } };
  Object.defineProperty(event, "dataTransfer", { value: { types, files, items: [{ kind: "string", type: "text/uri-list" }, ...files.map((file) => ({ kind: "file", type: file.type }))], dropEffect: "move" } });
  Object.defineProperty(event, "relatedTarget", { value: null });
  target.dispatchEvent(event);
  return event;
}
const drop = (...files: File[]) => drag("drop", files);
function paste(files: File[], target: EventTarget = board) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { files } });
  target.dispatchEvent(event);
  return event;
}
const key = () => board.dispatchEvent(new KeyboardEvent("keydown", { key: "v", metaKey: true, bubbles: true }));
const settled = () => vi.waitFor(() => { expect(last().holdMs).not.toBe(Infinity); });

describe("where a drop goes", () => {
  it("makes the files children of the node under the pointer, in their order, as one change", async () => {
    under = "wing"; selected = "root";
    const waiting: Array<() => void> = [];
    answer = (file) => new Promise((resolve) => waiting.push(() => resolve(json(200, { ok: true, bytes: 12, ...image(file.name[0]!) }))));
    drop(png("1.翼.png"), png("2"), png("3.webp"), png("4.png"));
    await vi.waitFor(() => expect(sent).toHaveLength(3)); // Three at a time.
    waiting[2]!(); waiting[1]!();
    await vi.waitFor(() => expect(sent).toHaveLength(4));
    expect(last()).toEqual({ text: "画像を送っています（2/4）。", isError: false, holdMs: Infinity });
    expect(added).toEqual([]);
    waiting[3]!(); waiting[0]!();
    await settled();
    expect(added).toEqual([{ parentId: "wing", scopeId: "root", select: true, images: [
      { name: "1.翼", image: image("1") }, { name: "2", image: image("2") }, { name: "3", image: image("3") }, { name: "4", image: image("4") },
    ] }]);
    expect(replaced).toEqual([]);
    expect(last()).toMatchObject({ text: "画像を 4 枚入れました。", isError: false });
    expect(sent.map((one) => [one.url, one.type])).toEqual(Array(4).fill(["/api/blobs", "image/png"]));
  });

  it("means the receiving node when no node is under the pointer, also when that is an image node", async () => {
    selected = "hub";
    drop(png("a.png"));
    await settled();
    expect(added.map((one) => one.parentId)).toEqual(["hub"]);
    expect(replaced).toEqual([]);
  });

  it("replaces the picture of an image node with one file, and takes no more than one", async () => {
    under = "hub";
    drop(png("new.png"));
    await settled();
    expect(replaced).toEqual([{ id: "hub", image: image("a", true) }]);
    expect(last().text).toBe("画像を差し替えました。");
    drop(png("a.png"), png("b.png"));
    expect(last()).toMatchObject({ text: "画像 node に落とせるのは 1 枚です。", isError: true });
    expect(sent).toHaveLength(1);
    expect(added).toEqual([]);
  });

  it("refuses an alias and what is not a node of the map, without sending anything", () => {
    under = "other"; drop(png("a.png"));
    expect(last()).toMatchObject({ text: "Alias nodes cannot own children.", isError: true });
    under = "card of the network"; drop(png("a.png"));
    expect(last()).toMatchObject({ text: "ここには画像を置けません。", isError: true });
    expect(sent).toEqual([]);
  });

  it("changes nothing in a view that is read only", () => {
    writable = false; under = "wing";
    drag("dragover", [png("a.png")]);
    drop(png("a.png"));
    expect(events).toEqual(["read-only"]);
    expect(sent).toEqual([]);
  });

  it("changes nothing when the node is gone by the time the files are sent", async () => {
    for (const gone of ["wing", "hub"]) {
      under = gone;
      answer = () => { delete nodes[gone]; return json(200, { ok: true, ...image("a") }); };
      drop(png("a.png"));
      await settled();
      expect(last()).toMatchObject({ text: "置き先の node が無くなったため、画像を入れませんでした。", isError: true });
    }
    expect([added, replaced]).toEqual([[], []]);
  });

  it("belongs to the scope that was open at the drop, and leaves the selection to a person who has moved on", async () => {
    answer = () => { scope = "elsewhere"; selected = "hub"; return json(200, { ok: true, ...image("a") }); };
    drop(png("a.png"));
    await settled();
    expect(added).toMatchObject([{ parentId: "wing", scopeId: "root", select: false }]);
  });
});

describe("files that are refused", () => {
  it("are named with the reason while the others become nodes", async () => {
    const large = png("大きい.png");
    Object.defineProperty(large, "size", { value: MAX_BLOB_BYTES + 1 });
    const folder = png("部品");
    folder.slice = () => ({ arrayBuffer: () => Promise.reject(new Error("a directory")) }) as unknown as Blob;
    answer = (file) => file.name === "壊れ.png" ? json(422, { ok: false, code: "BROKEN_IMAGE" }) : json(200, { ok: true, ...image("a") });
    drop(new File(["not an image"], "偽物.png", { type: "image/png" }), new File(["%PDF"], "図.pdf"), large, folder, png("壊れ.png"), png("良い.png"));
    await settled();
    expect(added[0]!.images.map((one) => one.name)).toEqual(["良い"]);
    expect(last()).toMatchObject({ isError: true, text: "画像を 1 枚入れました。入れられなかったファイル: 偽物.png、図.pdf（PNG・JPEG・WebP ではありません）、大きい.png（15 MB を超えています）、部品（読めません）、壊れ.png（画像が壊れています）。" });
    expect(last().holdMs).toBeGreaterThan(8000); // Long enough to be read.
    expect(sent.map((one) => one.file.name)).toEqual(["壊れ.png", "良い.png"]); // Only images leave the browser.
  });

  it("leave the map alone when none is left, and say what the server or the way to it did", async () => {
    answer = (file) => file.name === "a.png" ? json(413, {}) : file.name === "b.png" ? json(500, {}) : Promise.reject(new TypeError("Failed to fetch"));
    drop(png("a.png"), png("b.png"), png("c.png"));
    await settled();
    expect(added).toEqual([]);
    expect(last()).toMatchObject({ isError: true, text: "入れられなかったファイル: a.png（画素が多すぎます）、b.png（server が受け取れませんでした）、c.png（server に送れませんでした）。" });
  });

  it("are counted after the first five", async () => {
    drop(...Array.from({ length: 8 }, (_, i) => new File(["x"], `${i}.txt`)));
    await settled();
    expect(last().text).toBe("入れられなかったファイル: 0.txt、1.txt、2.txt、3.txt、4.txt（PNG・JPEG・WebP ではありません）、ほか 3 件。");
  });
});

describe("a drag over the page", () => {
  it("marks the node that would receive the files, once per node, and clears the mark", () => {
    under = "wing";
    const event = drag("dragenter", [png("a.png")]);
    drag("dragover", [png("a.png")]);
    expect([event.defaultPrevented, event.dataTransfer.dropEffect]).toEqual([true, "copy"]);
    under = null; selected = "root"; drag("dragover", [png("a.png")]);
    under = "hub"; drag("dragover", [png("a.png")]);
    drag("dragover", [png("a.png"), png("b.png")]); // Two do not fit on an image node.
    under = "wing"; drag("dragover", [png("a.png"), png("b.png")]);
    drag("dragleave", []);
    expect(events).toEqual(["mark wing", "mark root", "mark hub", "mark null", "mark wing", "mark null"]);
  });

  it("never lets the browser open a file, and takes none beside the board", () => {
    const beside = drag("dragover", [png("a.png")], panel);
    expect([beside.defaultPrevented, beside.dataTransfer.dropEffect]).toEqual([true, "none"]);
    expect(drag("drop", [png("a.png")], panel).defaultPrevented).toBe(true);
    expect(sent).toEqual([]);
  });

  it("leaves a drag without files alone", () => {
    for (const type of ["dragenter", "dragover", "drop"]) expect(drag(type, [], board, ["text/plain"]).defaultPrevented).toBe(false);
    expect(events).toEqual([]);
  });
});

describe("a paste", () => {
  it("acts only when the key press of the map asked for it", async () => {
    expect(paste([png("image.png")]).defaultPrevented).toBe(false);
    key(); input.armPaste();
    expect(paste([png("image.png")]).defaultPrevented).toBe(true);
    expect(paste([png("image.png")]).defaultPrevented).toBe(false);
    await settled();
    expect(added).toHaveLength(1);
    expect(events).toEqual([]);
  });

  it("pastes the nodes when the event does not come, before the next key acts", () => {
    vi.useFakeTimers();
    input.armPaste();
    expect(events).toEqual([]);
    vi.runAllTimers();
    expect(events).toEqual(["paste nodes"]);
    key(); input.armPaste(); key();
    expect(events).toEqual(["paste nodes", "paste nodes"]);
    expect(paste([png("image.png")]).defaultPrevented).toBe(false); // Later, a paste into a text field.
    vi.runAllTimers();
    expect(events).toHaveLength(2);
    input.armPaste(); paste([]); vi.runAllTimers(); // The event came: the nodes are pasted once.
    expect(events).toHaveLength(3);
  });

  it("makes the images children of the receiving node, and names one without a name of its own", async () => {
    selected = "hub"; under = "wing"; // Where the pointer is does not matter.
    input.armPaste(); paste([png("image.png"), png("AS028.v2.jpg", "image/jpeg")]);
    await settled();
    expect(added).toMatchObject([{ parentId: "hub", images: [{ name: "画像" }, { name: "AS028.v2" }] }]);
    expect(events).toEqual([]);
  });

  it("pastes the nodes when no image is in the clipboard, or while cut nodes wait", async () => {
    input.armPaste(); paste([]);
    input.armPaste(); paste([new File(["text"], "a.txt", { type: "text/plain" })]);
    cut = true; input.armPaste(); paste([png("image.png")]);
    expect(events).toEqual(["paste nodes", "paste nodes", "paste nodes"]);
    expect(sent).toEqual([]);
  });

  it("refuses an alias", () => {
    selected = "other"; input.armPaste(); paste([png("image.png")]);
    expect(last()).toMatchObject({ text: "Alias nodes cannot own children.", isError: true });
  });
});

it("never shows a hash or an ID", async () => {
  under = "wing"; drop(png("a.png")); await settled();
  under = "hub"; drop(png("a.png")); await settled();
  answer = () => json(404, { error: ref("a") }); drop(png("a.png")); await settled();
  for (const { text } of statuses) expect(text).not.toMatch(/sha256|[0-9a-f]{16}|wing|hub/);
});
