import { browserUrlPath } from "./m3e_url";
// A reference to a blob (Database_Spec 3.9): the SHA-256 of its bytes.
// The bytes stay in the blob store; records and Commands carry only the reference.

export type BlobRef = `sha256:${string}`;

/** The largest image a server accepts. */
export const MAX_BLOB_BYTES = 15 * 1024 * 1024;

const BLOB_REF = /^sha256:[0-9a-f]{64}$/;

export function isBlobRef(value: unknown): value is BlobRef {
  return typeof value === "string" && BLOB_REF.test(value);
}

/** The 64 hexadecimal digits that name the blob in the store and in a URL. */
export function blobHex(ref: BlobRef): string {
  return ref.slice("sha256:".length);
}

/** The reference named by these digits, or null when they name none. */
export function blobRefOfHex(hex: string): BlobRef | null {
  const ref = `sha256:${hex}`;
  return isBlobRef(ref) ? ref : null;
}

const BLOB_URL = "/api/blobs/";

export function blobUrl(ref: BlobRef): string {
  return browserUrlPath(BLOB_URL + blobHex(ref));
}

export function isBlobUrl(url: string): boolean {
  return url.startsWith(BLOB_URL) || url.startsWith(browserUrlPath(BLOB_URL));
}
