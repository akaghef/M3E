import { crc32, deflateSync } from "node:zlib";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import sharp from "sharp";
import { MAX_BLOB_BYTES } from "../../src/shared/blob_ref";
import { THUMB_SIDE } from "../../src/shared/image_node";
import { acceptImage, imageMetaOf, type ImageRefusal } from "../../src/node/blob/accept_image";
import { blobStoreFor, type BlobStore } from "../../src/node/blob/blob_store";

const directories: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-accept-"));
  directories.push(dir);
  return dir;
}

function filesUnder(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(child));
    else found.push(child);
  }
  return found;
}

function store(): BlobStore {
  return blobStoreFor(tempDir());
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])) >>> 0, 0);
  return Buffer.concat([length, name, data, crc]);
}

/** A PNG header whose dimensions exceed the pixel limit and whose pixels do not decode. */
function pngOverPixelLimit(): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(10_000, 0);
  ihdr.writeUInt32BE(10_001, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.alloc(0))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function solid(format: "png" | "jpeg" | "webp" | "gif", width: number, height: number): Promise<Buffer> {
  const image = sharp({ create: { width, height, channels: 3, background: { r: 20, g: 180, b: 40 } } });
  if (format === "png") return image.png().toBuffer();
  if (format === "jpeg") return image.jpeg().toBuffer();
  if (format === "webp") return image.webp().toBuffer();
  return image.gif().toBuffer();
}

async function cut(format: "png" | "jpeg", width: number, height: number): Promise<Buffer> {
  const full = await solid(format, width, height);
  return full.subarray(0, Math.floor(full.length * (format === "jpeg" ? 0.8 : 0.7)));
}

async function expectRefused(bytes: Buffer, code: ImageRefusal): Promise<void> {
  const dir = tempDir();
  await expect(acceptImage(blobStoreFor(dir), bytes)).rejects.toMatchObject({ name: "ImageRefused", code });
  expect(filesUnder(path.join(dir, "blobs"))).toEqual([]);
}

afterEach(() => {
  for (const dir of directories.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

it("accepts PNG, JPEG, and WebP and stores the original bytes", async () => {
  for (const format of ["png", "jpeg", "webp"] as const) {
    const bytes = await solid(format, 30, 12);
    const kept = store();
    const accepted = await acceptImage(kept, bytes);
    expect(accepted).toMatchObject({
      mime: `image/${format}`,
      width: 30,
      height: 12,
      bytes: bytes.length,
    });
    expect(accepted.thumb).toBeUndefined();
    expect((await kept.read(accepted.blob))?.equals(bytes)).toBe(true);
    expect(await imageMetaOf(kept, accepted.blob)).toEqual({
      blob: accepted.blob,
      width: 30,
      height: 12,
      mime: accepted.mime,
    });
  }
});

it("refuses SVG, GIF, and plain text before decoding them", async () => {
  const gif = await solid("gif", 8, 8);
  expect(gif.subarray(0, 6).toString("ascii")).toBe("GIF89a");
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="red"/></svg>`,
  );
  await expectRefused(gif, "UNSUPPORTED_FORMAT");
  await expectRefused(svg, "UNSUPPORTED_FORMAT");
  await expectRefused(Buffer.from("not an image"), "UNSUPPORTED_FORMAT");
});

it("refuses a JPEG and a PNG cut short, above and below the thumbnail side", async () => {
  await expectRefused(await cut("jpeg", 120, 80), "BROKEN_IMAGE");
  await expectRefused(await cut("png", 120, 80), "BROKEN_IMAGE");
  await expectRefused(await cut("jpeg", 600, 400), "BROKEN_IMAGE");
  await expectRefused(await cut("png", 600, 400), "BROKEN_IMAGE");
});

it("refuses an image over the pixel limit without decoding it", async () => {
  const bytes = pngOverPixelLimit();
  // Decoding this file is a libpng error. The pixel limit must win before that.
  await expect(sharp(bytes, { failOn: "error" }).raw().toBuffer()).rejects.toThrow(/libpng|pixel limit/);
  await expectRefused(bytes, "TOO_LARGE");
});

it("refuses a body over the byte limit and stores nothing", async () => {
  const bytes = Buffer.alloc(MAX_BLOB_BYTES + 1);
  bytes[0] = 0x89;
  bytes[1] = 0x50;
  await expectRefused(bytes, "TOO_LARGE");
});

it("swaps width and height for EXIF orientation 6 and stores an upright thumbnail", async () => {
  const width = 600;
  const height = 200;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 3;
      const left = x < width / 2;
      raw[index] = left ? 255 : 0;
      raw[index + 1] = 0;
      raw[index + 2] = left ? 0 : 255;
    }
  }
  const bytes = await sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 95 })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const kept = store();
  const accepted = await acceptImage(kept, bytes);
  expect(accepted.width).toBe(height);
  expect(accepted.height).toBe(width);
  expect(accepted.mime).toBe("image/jpeg");
  expect(accepted.thumb).toBeDefined();
  const thumb = await kept.read(accepted.thumb!);
  if (!thumb) throw new Error("thumbnail was not stored");
  const meta = await sharp(thumb).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.exif).toBeUndefined();
  expect(meta.icc).toBeUndefined();
  expect(meta.orientation).toBeUndefined();
  expect(meta.width).toBeLessThanOrEqual(THUMB_SIDE);
  expect(meta.height).toBeLessThanOrEqual(THUMB_SIDE);
  expect(meta.height!).toBeGreaterThan(meta.width!);

  const seen = await sharp(thumb).raw().toBuffer();
  const upright = await sharp(bytes).rotate().resize(meta.width, meta.height, { fit: "fill" }).raw().toBuffer();
  const sideways = await sharp(bytes).resize(meta.width, meta.height, { fit: "fill" }).raw().toBuffer();
  const mean = (left: Buffer, right: Buffer) => {
    let sum = 0;
    const count = Math.min(left.length, right.length);
    for (let i = 0; i < count; i += 1) sum += Math.abs(left[i]! - right[i]!);
    return sum / count;
  };
  expect(mean(seen, upright)).toBeLessThan(30);
  expect(mean(seen, sideways)).toBeGreaterThan(mean(seen, upright) + 40);
  expect((await kept.read(accepted.blob))?.equals(bytes)).toBe(true);
  expect(await imageMetaOf(kept, accepted.blob)).toEqual({
    blob: accepted.blob,
    width: height,
    height: width,
    mime: "image/jpeg",
  });
});

it("makes a thumbnail at 481 pixels and none at 480", async () => {
  const wide = store();
  const large = await acceptImage(wide, await solid("png", 481, 20));
  expect(large.thumb).toBeDefined();
  const thumb = await sharp((await wide.read(large.thumb!))!).metadata();
  expect(thumb.format).toBe("webp");
  expect(thumb.width).toBeLessThanOrEqual(THUMB_SIDE);
  expect(thumb.height).toBeLessThanOrEqual(THUMB_SIDE);
  const small = await acceptImage(store(), await solid("png", 480, 20));
  expect(small.thumb).toBeUndefined();
});

it("keeps at least one pixel on the short side of a very long thumbnail", async () => {
  const kept = store();
  const accepted = await acceptImage(kept, await solid("png", 20_000, 1));
  expect(accepted.thumb).toBeDefined();
  const thumb = await kept.read(accepted.thumb!);
  const meta = await sharp(thumb!).metadata();
  expect(meta.format).toBe("webp");
  expect(meta.width).toBeGreaterThanOrEqual(1);
  expect(meta.height).toBeGreaterThanOrEqual(1);
  expect(meta.width).toBeLessThanOrEqual(THUMB_SIDE);
  expect(meta.height).toBeLessThanOrEqual(THUMB_SIDE);
  expect(Math.min(meta.width!, meta.height!)).toBeGreaterThanOrEqual(1);
});

it("reads dimensions of a truncated image without decoding every pixel", async () => {
  const full = await solid("jpeg", 64, 40);
  const bytes = full.subarray(0, Math.floor(full.length * 0.95));
  await expect(sharp(bytes, { limitInputPixels: 100_000_000, failOn: "error" }).raw().toBuffer()).rejects.toThrow();
  const kept = store();
  const ref = await kept.write(bytes);
  expect(await imageMetaOf(kept, ref)).toEqual({
    blob: ref,
    width: 64,
    height: 40,
    mime: "image/jpeg",
  });
  const missing = await kept.write(Buffer.from("notes"));
  expect(await imageMetaOf(kept, missing)).toBeNull();
});
