// The image extension `m3e:nodeType:image` (Database_Spec 10.10).
// Field values live in attributes `m3e:nodeType:image/<field>` (10.3).

import type { BlobRef } from "./blob_ref";

export const IMAGE_EXTENSION = "m3e:nodeType:image";
export const IMAGE_EXTENSION_REF = `${IMAGE_EXTENSION}@1`;

export const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageMime = typeof IMAGE_MIMES[number];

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
