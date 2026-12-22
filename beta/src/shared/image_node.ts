// The image extension `m3e:nodeType:image` (Database_Spec 10.10).
// Field values live in attributes `m3e:nodeType:image/<field>` (10.3).

import { isBlobRef, type BlobRef } from "./blob_ref";
import { parseExtensionRef } from "./record_model/extensions";
import { compareStrings, type ExtensionDefRecord } from "./record_model/types";

export const IMAGE_EXTENSION = "m3e:nodeType:image";
export const IMAGE_EXTENSION_REF = `${IMAGE_EXTENSION}@1`;

export const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageMime = typeof IMAGE_MIMES[number];

/** The format that the leading bytes tell, or null when it is none of the accepted ones. */
export function imageMimeOf(bytes: Uint8Array): ImageMime | null {
  const head = String.fromCharCode(...bytes.subarray(0, 12));
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("RIFF") && head.startsWith("WEBP", 8)) return "image/webp";
  return null;
}

/** The longest side of a thumbnail in pixels. An image that is not larger has no thumbnail. */
export const THUMB_SIDE = 480;

/** The fields of an image node, as the server read them from the bytes. */
export interface ImageMeta {
  blob: BlobRef;
  /** Pixels of the image the way it is seen, after its EXIF orientation. */
  width: number;
  height: number;
  mime: ImageMime;
  thumb?: BlobRef;
}

const IMAGE_FIELDS = ["blob", "width", "height", "mime", "thumb"] as const;

function imageAttr(field: string): string {
  return `${IMAGE_EXTENSION}/${field}`;
}

/** The extensionDef of 10.10. It lives in code; a workspace does not register a record for it. */
export const IMAGE_EXTENSION_DEF: ExtensionDefRecord = {
  kind: "extensionDef",
  name: IMAGE_EXTENSION,
  version: 1,
  target: "node",
  fields: [
    { name: "blob", type: "blobRef", required: true },
    { name: "width", type: "int", required: true },
    { name: "height", type: "int", required: true },
    { name: "mime", type: "enum", values: [...IMAGE_MIMES], required: true },
    { name: "thumb", type: "blobRef" },
  ],
  render: { attributes: IMAGE_FIELDS.map(imageAttr), size: "attribute" },
  rev: 0,
};

/** The name of an image node made from a file: without the last extension, and composed, since macOS hands out decomposed kana. */
export function imageNameOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return (dot > 0 ? fileName.slice(0, dot) : fileName).normalize("NFC");
}

export function isImageNode(node: { extensions?: readonly string[] }): boolean {
  return node.extensions?.some((entry) => parseExtensionRef(entry)?.name === IMAGE_EXTENSION) ?? false;
}

function isImageInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isImageMime(value: unknown): value is ImageMime {
  return typeof value === "string" && (IMAGE_MIMES as readonly string[]).includes(value);
}

/** The image this node stores, or null when the extension or a present field does not hold. */
export function readImage(node: { extensions?: readonly string[]; attributes?: Readonly<Record<string, unknown>> }): ImageMeta | null {
  if (!isImageNode(node)) return null;
  const attributes = node.attributes ?? {};
  const blob = attributes[imageAttr("blob")];
  const width = attributes[imageAttr("width")];
  const height = attributes[imageAttr("height")];
  const mime = attributes[imageAttr("mime")];
  if (!isBlobRef(blob) || !isImageInt(width) || !isImageInt(height) || !isImageMime(mime)) return null;
  const thumbKey = imageAttr("thumb");
  const thumb = attributes[thumbKey];
  if (thumb === undefined) return { blob, width, height, mime };
  if (!isBlobRef(thumb)) return null;
  return { blob, width, height, mime, thumb };
}

/**
 * Writes the five image fields. Numbers are stored as JSON numbers through the cast below;
 * every other reader keeps treating attributes as strings.
 */
export function writeImage(node: { nodeType?: string; extensions?: string[]; attributes: Record<string, string> }, meta: ImageMeta): void {
  const attributes = node.attributes as Record<string, unknown>;
  attributes[imageAttr("blob")] = meta.blob;
  attributes[imageAttr("width")] = meta.width;
  attributes[imageAttr("height")] = meta.height;
  attributes[imageAttr("mime")] = meta.mime;
  if (meta.thumb !== undefined) attributes[imageAttr("thumb")] = meta.thumb;
  else delete attributes[imageAttr("thumb")];
  node.nodeType = "image";
  if (!isImageNode(node)) {
    const list = node.extensions ? [...node.extensions] : [];
    const at = list.findIndex((entry) => compareStrings(entry, IMAGE_EXTENSION_REF) > 0);
    list.splice(at < 0 ? list.length : at, 0, IMAGE_EXTENSION_REF);
    node.extensions = list;
  }
}

const FRAME_MAX_W = 240;
const FRAME_MAX_H = 180;
const FRAME_MIN_W = 40;
const FRAME_MIN_H = 30;

function positiveFinite(value: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/** Frame for an image of this pixel size: fit inside 240×180, never enlarge, then at least 40×30. */
export function imageFrame(width: number, height: number): { w: number; h: number } {
  if (!positiveFinite(width) || !positiveFinite(height)) return { w: FRAME_MIN_W, h: FRAME_MIN_H };
  const scale = Math.min(1, FRAME_MAX_W / width, FRAME_MAX_H / height);
  return { w: Math.max(FRAME_MIN_W, width * scale), h: Math.max(FRAME_MIN_H, height * scale) };
}
