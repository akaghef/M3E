// Turn an uploaded image into stored bytes plus the fields an image node records.
// The format is decided from the leading bytes. The sender's Content-Type is not consulted.
import sharp from "sharp";
import { MAX_BLOB_BYTES, type BlobRef } from "../../shared/blob_ref";
import { THUMB_SIDE, type ImageMeta, type ImageMime } from "../../shared/image_node";
import type { BlobStore } from "./blob_store";

const PIXEL_LIMIT = 100_000_000;

const SHARP_OPTIONS = { limitInputPixels: PIXEL_LIMIT, failOn: "error" as const };

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const REFUSED = {
  UNSUPPORTED_FORMAT: "Only PNG, JPEG, and WebP images are accepted.",
  BROKEN_IMAGE: "The image is incomplete or damaged.",
  TOO_LARGE: "The image is too large.",
} as const;

export type ImageRefusal = keyof typeof REFUSED;

export class ImageRefused extends Error {
  readonly code: ImageRefusal;
  constructor(code: ImageRefusal) {
    super(REFUSED[code]);
    this.name = "ImageRefused";
    this.code = code;
  }
}

export interface AcceptedImage extends ImageMeta {
  bytes: number;
}

/** PNG, JPEG, or WebP from the leading bytes, or null for anything else. */
export function imageMimeOf(bytes: Buffer): ImageMime | null {
  if (bytes.length >= PNG.length && bytes.subarray(0, PNG.length).equals(PNG)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12
    && bytes.toString("ascii", 0, 4) === "RIFF"
    && bytes.toString("ascii", 8, 12) === "WEBP"
  ) return "image/webp";
  return null;
}

function refusedFromSharp(error: unknown): ImageRefused {
  const message = error instanceof Error ? error.message : "";
  // sharp reports the pixel limit from the header, before it decodes the pixels.
  if (message.includes("exceeds pixel limit")) return new ImageRefused("TOO_LARGE");
  return new ImageRefused("BROKEN_IMAGE");
}

/** Width and height after EXIF orientation. Values 5–8 swap the two sides. */
function oriented(width: number, height: number, orientation: number | undefined): { width: number; height: number } {
  if (orientation !== undefined && orientation >= 5 && orientation <= 8) return { width: height, height: width };
  return { width, height };
}

function overPixelLimit(width: number, height: number): boolean {
  return BigInt(width) * BigInt(height) > BigInt(PIXEL_LIMIT);
}

/** Both sides fit in THUMB_SIDE, and the short side stays at least one pixel. */
function thumbnailSize(width: number, height: number): { width: number; height: number } {
  const scale = THUMB_SIDE / Math.max(width, height);
  return {
    width: Math.min(THUMB_SIDE, Math.max(1, Math.round(width * scale))),
    height: Math.min(THUMB_SIDE, Math.max(1, Math.round(height * scale))),
  };
}

/**
 * Decode every pixel. Above THUMB_SIDE the thumbnail resize is the decode, so the
 * raw pixels of a large image are never held as one buffer. At or below it, a raw
 * decode is at most THUMB_SIDE square.
 */
async function decodeAndMaybeThumb(bytes: Buffer, width: number, height: number): Promise<Buffer | undefined> {
  if (Math.max(width, height) <= THUMB_SIDE) {
    await sharp(bytes, SHARP_OPTIONS).rotate().raw().toBuffer();
    return undefined;
  }
  const size = thumbnailSize(width, height);
  // rotate() applies the EXIF orientation and the WebP encoder keeps no metadata.
  return sharp(bytes, SHARP_OPTIONS)
    .rotate()
    .resize(size.width, size.height, { fit: "fill" })
    .webp()
    .toBuffer();
}

export async function acceptImage(store: BlobStore, bytes: Buffer): Promise<AcceptedImage> {
  if (bytes.length > MAX_BLOB_BYTES) throw new ImageRefused("TOO_LARGE");
  const mime = imageMimeOf(bytes);
  if (!mime) throw new ImageRefused("UNSUPPORTED_FORMAT");

  let width: number;
  let height: number;
  try {
    const meta = await sharp(bytes, SHARP_OPTIONS).metadata();
    if (!meta.width || !meta.height) throw new ImageRefused("BROKEN_IMAGE");
    if (overPixelLimit(meta.width, meta.height)) throw new ImageRefused("TOO_LARGE");
    ({ width, height } = oriented(meta.width, meta.height, meta.orientation));
  } catch (error) {
    if (error instanceof ImageRefused) throw error;
    throw refusedFromSharp(error);
  }

  let thumbBytes: Buffer | undefined;
  try {
    thumbBytes = await decodeAndMaybeThumb(bytes, width, height);
  } catch (error) {
    if (error instanceof ImageRefused) throw error;
    throw refusedFromSharp(error);
  }

  const blob = await store.write(bytes);
  const thumb = thumbBytes ? await store.write(thumbBytes) : undefined;
  return { blob, width, height, mime, bytes: bytes.length, ...(thumb ? { thumb } : {}) };
}

/** Dimensions and type from the stored bytes, without decoding every pixel. */
export async function imageMetaOf(store: BlobStore, ref: BlobRef): Promise<Omit<ImageMeta, "thumb"> | null> {
  const bytes = await store.read(ref);
  if (!bytes) return null;
  const mime = imageMimeOf(bytes);
  if (!mime) return null;
  try {
    const meta = await sharp(bytes, SHARP_OPTIONS).metadata();
    if (!meta.width || !meta.height || overPixelLimit(meta.width, meta.height)) return null;
    const size = oriented(meta.width, meta.height, meta.orientation);
    return { blob: ref, width: size.width, height: size.height, mime };
  } catch {
    return null;
  }
}
