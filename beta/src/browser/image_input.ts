import { browserUrlPath } from "../shared/m3e_url";
// Image files that a person drops on the board or pastes. They become image nodes, or the new picture of one.
// The bytes go to /api/blobs first. The map changes once, when every file of the drop or paste has its answer.

import { MAX_BLOB_BYTES } from "../shared/blob_ref";
import { imageMimeOf, imageNameOf, isImageNode, type ImageMeta } from "../shared/image_node";
import { inParallel } from "../shared/in_parallel";
import type { TreeNode } from "../shared/types";

const UPLOADS_AT_ONCE = 3;
/** The paste event follows its key press within milliseconds, or it does not come at all. A busy browser gets time. */
const PASTE_EVENT_MS = 1000;
const NAMES_SHOWN = 5;

const NO_PLACE = "ここには画像を置けません。";
const ALIAS = "Alias nodes cannot own children.";
const ONE_ONLY = "画像 node に落とせるのは 1 枚です。";
const GONE = "置き先の node が無くなったため、画像を入れませんでした。";
const NOT_AN_IMAGE = "PNG・JPEG・WebP ではありません";
const TOO_MANY_BYTES = `${MAX_BLOB_BYTES / 1024 / 1024} MB を超えています`;
const REFUSED_BY_SERVER: Record<number, string> = {
  413: "画素が多すぎます",
  415: NOT_AN_IMAGE,
  422: "画像が壊れています",
};

export interface NamedImage {
  name: string;
  image: ImageMeta;
}

/** Where the files go, or why they do not. */
type Target = { parentId: string } | { replaceId: string } | { refusal: string };

export interface ImageInputHost {
  board: HTMLElement;
  /** A node of the open map. A NETWORK card is none. */
  node(id: string): TreeNode | undefined;
  nodeAt(event: DragEvent): string | null;
  /** The node that receives what has no node under the pointer: a paste, or a drop on empty space. */
  receiver(): string;
  writable(): boolean;
  /** Tells the person why a view cannot be changed. */
  refuseReadOnly(): void;
  /** Shows the node that would receive the files with the drop mark of a node move. */
  markReceiver(id: string | null): void;
  /** Adds the images as the last children: one undo step, one save. */
  add(parentId: string, images: readonly NamedImage[], place: { scopeId: string; select: boolean }): void;
  replace(id: string, image: ImageMeta): void;
  scope(): string;
  selected(): string;
  cutWaits(): boolean;
  pasteNodes(): void;
  /** `holdMs` is how long the message stays; without it the usual time. */
  status(message: string, isError?: boolean, holdMs?: number): void;
}

function targetAt(host: ImageInputHost, under: string | null, files: number): Target {
  const id = under ?? host.receiver();
  const node = host.node(id);
  if (!node) return { refusal: NO_PLACE };
  if (node.nodeType === "alias") return { refusal: ALIAS };
  if (under === null || !isImageNode(node)) return { parentId: id };
  return files > 1 ? { refusal: ONE_ONLY } : { replaceId: id };
}

/** The image as the server read it, or the reason it was not taken. Only an image leaves the browser. */
async function send(file: File): Promise<ImageMeta | string> {
  if (file.size > MAX_BLOB_BYTES) return TOO_MANY_BYTES;
  const head = await file.slice(0, 16).arrayBuffer().catch(() => null);
  if (!head) return "読めません"; // A directory, or a file that has moved.
  const type = imageMimeOf(new Uint8Array(head));
  if (!type) return NOT_AN_IMAGE;
  try {
    const response = await fetch(browserUrlPath("/api/blobs"), { method: "POST", headers: { "Content-Type": type }, body: file });
    if (!response.ok) return REFUSED_BY_SERVER[response.status] ?? "server が受け取れませんでした";
    const { blob, width, height, mime, thumb } = await response.json() as ImageMeta;
    return { blob, width, height, mime, ...(thumb ? { thumb } : {}) };
  } catch {
    return "server に送れませんでした";
  }
}

/** Every refused file with its reason, the files of one reason together. */
function refusalText(refused: ReadonlyArray<{ name: string; reason: string }>): string {
  if (refused.length === 0) return "";
  const byReason = new Map<string, string[]>();
  for (const { name, reason } of refused.slice(0, NAMES_SHOWN)) byReason.set(reason, [...byReason.get(reason) ?? [], name]);
  const groups = [...byReason].map(([reason, names]) => `${names.join("、")}（${reason}）`);
  const rest = refused.length > NAMES_SHOWN ? `、ほか ${refused.length - NAMES_SHOWN} 件` : "";
  return `入れられなかったファイル: ${groups.join("、")}${rest}。`;
}

const readingTime = (message: string): number => Math.max(2500, message.length * 120);

export function connectImageInput(host: ImageInputHost): { armPaste(): void } {
  async function take(files: ReadonlyArray<{ name: string; file: File }>, target: Target): Promise<void> {
    if ("refusal" in target) { host.status(target.refusal, true); return; }
    const scopeId = host.scope(), selected = host.selected();
    let answered = 0;
    const progress = (): void => host.status(`画像を送っています（${answered}/${files.length}）。`, false, Infinity);
    progress();
    const answers = new Map<File, ImageMeta | string>();
    await inParallel(files, UPLOADS_AT_ONCE, async ({ file }) => {
      answers.set(file, await send(file));
      answered += 1;
      progress();
    });

    const images: NamedImage[] = [], refused: Array<{ name: string; reason: string }> = [];
    for (const { name, file } of files) {
      const answer = answers.get(file)!;
      if (typeof answer === "string") refused.push({ name: file.name, reason: answer });
      else images.push({ name, image: answer });
    }
    let said = "";
    if (images.length > 0) {
      const replacing = "replaceId" in target;
      const id = replacing ? target.replaceId : target.parentId;
      if (!host.node(id)) { host.status(GONE, true, readingTime(GONE)); return; }
      if (replacing) host.replace(id, images[0]!.image);
      else host.add(id, images, { scopeId, select: host.selected() === selected });
      said = replacing ? "画像を差し替えました。" : `画像を ${images.length} 枚入れました。`;
    }
    const message = said + refusalText(refused);
    host.status(message, refused.length > 0, readingTime(message));
  }

  const carriesFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes("Files") ?? false;
  const overBoard = (event: DragEvent): boolean => event.target instanceof Node && host.board.contains(event.target);
  let marked: string | null = null;
  const mark = (id: string | null): void => { if (id !== marked) host.markReceiver(marked = id); };

  const over = (event: DragEvent): void => {
    if (!carriesFiles(event)) return;
    event.preventDefault(); // Otherwise the browser opens the file and leaves the map.
    const taken = overBoard(event);
    event.dataTransfer!.dropEffect = taken ? "copy" : "none";
    if (!taken || !host.writable()) { mark(null); return; }
    // An image dragged from a web page brings its address as text beside the file.
    const files = [...event.dataTransfer!.items].filter((item) => item.kind === "file").length;
    const under = host.nodeAt(event);
    mark("refusal" in targetAt(host, under, files) ? null : under ?? host.receiver());
  };
  window.addEventListener("dragenter", over);
  window.addEventListener("dragover", over);
  window.addEventListener("dragleave", (event) => { if (event.relatedTarget === null) mark(null); });
  window.addEventListener("drop", (event) => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    mark(null);
    const files = [...event.dataTransfer!.files];
    if (!overBoard(event) || files.length === 0) return;
    if (!host.writable()) { host.refuseReadOnly(); return; }
    void take(files.map((file) => ({ name: imageNameOf(file.name), file })), targetAt(host, host.nodeAt(event), files.length));
  });

  // The key press decides whether a paste is meant for the map: it has every guard of the keyboard. The event that
  // follows it brings the contents of the clipboard. A key press sent by a program may come without that event, and
  // then the nodes are pasted: after the wait, or before the next key.
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const stopWaiting = (): boolean => {
    const waited = waiting !== undefined;
    clearTimeout(waiting);
    waiting = undefined;
    return waited;
  };
  const pasteWithoutEvent = (): void => { if (stopWaiting()) host.pasteNodes(); };
  window.addEventListener("keydown", pasteWithoutEvent, true);
  document.addEventListener("paste", (event) => {
    if (!stopWaiting()) return;
    event.preventDefault();
    const files = host.cutWaits() ? [] : [...event.clipboardData?.files ?? []].filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) { host.pasteNodes(); return; }
    // Browsers call an image that was copied out of an application image.png.
    void take(files.map((file) => ({ name: file.name === "image.png" ? "画像" : imageNameOf(file.name), file })), targetAt(host, null, files.length));
  });
  return { armPaste: () => { waiting = setTimeout(pasteWithoutEvent, PASTE_EVENT_MS); } };
}
