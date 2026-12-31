/**
 * The blobs of a device and its remote. A push sends the ones its Commands refer to, and a reader
 * fetches one this device lacks. Everything works on the references it is given: nothing here
 * lists a store or a blob folder, so the cost follows the change.
 */
import { blobHex, MAX_BLOB_BYTES, type BlobRef } from "../../shared/blob_ref";
import type { FetchMissingResult } from "../blob/blob_http";
import type { BlobStore } from "../blob/blob_store";
import { inParallel } from "../../shared/in_parallel";
import type { SyncIdentity } from "../record_store/sync_types";
import { deviceHeaders } from "./cohort";
import { LocalSyncError } from "./remote_request";

const UPLOADS_AT_ONCE = 3;
const BLOB_TIMEOUT_MS = 120_000;
/** The remote takes this many references in one question. */
const QUESTION_LIMIT = 1000;

/** The remote as `LocalSync` reaches it. */
export interface RemoteLink {
  identity(): SyncIdentity;
  /** A route of the remote, fenced to the history this device is bound to. */
  url(route: string): URL;
  call<T extends SyncIdentity>(url: URL, options?: RequestInit, timeoutMs?: number): Promise<T>;
}

/** Null when the body is longer than `limit`. Leaving the loop cancels the rest of it. */
async function readAtMost(response: Response, limit: number): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array> ?? []) {
    size += chunk.byteLength;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export class RemoteBlobs {
  /**
   * What this process knows to be on the remote. It is never stored: a restart asks again. It
   * lives as long as the `LocalSync`, which is bound to one history.
   */
  private readonly present = new Set<BlobRef>();
  /** Two pushes at once share a running upload. */
  private readonly uploads = new Map<BlobRef, Promise<void>>();

  constructor(private readonly store: BlobStore, private readonly remote: RemoteLink) {}

  onRemote(ref: BlobRef): boolean { return this.present.has(ref); }

  /** After `send`: neither side holds the blob, so the remote refuses what refers to it. */
  nowhere(ref: BlobRef): boolean { return !this.present.has(ref) && !this.store.has(ref); }

  /** True when the blob was believed to be on the remote. */
  forget(ref: BlobRef): boolean { return this.present.delete(ref); }

  /**
   * Put what the remote lacks and this device holds. A blob neither holds is left to the remote,
   * which refuses the Command that refers to it.
   */
  async send(refs: readonly BlobRef[]): Promise<void> {
    const unknown = refs.filter((ref) => !this.present.has(ref));
    for (let start = 0; start < unknown.length; start += QUESTION_LIMIT) {
      const asked = unknown.slice(start, start + QUESTION_LIMIT);
      const missing = new Set(await this.missing(asked));
      for (const ref of asked) if (!missing.has(ref)) this.present.add(ref);
      await inParallel(asked.filter((ref) => missing.has(ref) && this.store.has(ref)), UPLOADS_AT_ONCE, (ref) => this.upload(ref));
    }
  }

  /** The lazy fetch of `/api/blobs`. It leaves the state of the synchronization alone. */
  async fetch(ref: BlobRef): Promise<FetchMissingResult> {
    try {
      const response = await fetch(this.remote.url(`/api/sync/blobs/${blobHex(ref)}`), {
        headers: deviceHeaders(), redirect: "manual", signal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
      if (response.status === 404) {
        // An older remote answers 404 to the route itself: that says nothing about the blob.
        const body = await response.json().catch(() => null) as { code?: unknown } | null;
        return body?.code === "BLOB_MISSING" ? "missing" : "unreachable";
      }
      if (!response.ok) {
        await response.body?.cancel();
        return "unreachable";
      }
      const bytes = await readAtMost(response, MAX_BLOB_BYTES);
      if (bytes === null) return "unreachable";
      await this.store.write(bytes, ref); // Refuses bytes that are not this blob.
      this.present.add(ref);
      return "stored";
    } catch {
      return "unreachable";
    }
  }

  private async missing(blobs: readonly BlobRef[]): Promise<BlobRef[]> {
    try {
      const { missing } = await this.remote.call<SyncIdentity & { missing: BlobRef[] }>(this.remote.url("/api/sync/blobs/missing"), {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...this.remote.identity(), blobs }),
      });
      if (Array.isArray(missing)) return missing;
    } catch (error) {
      if (!(error instanceof LocalSyncError) || error.remoteStatus !== 404) throw error;
      throw new LocalSyncError(409, "REMOTE_NEEDS_UPDATE", "remote の M3E を更新してください。画像を含む変更は、この端末に残っています。");
    }
    throw new LocalSyncError(502, "REMOTE_REFUSED", "The remote did not return a sync response.");
  }

  private upload(ref: BlobRef): Promise<void> {
    const running = this.uploads.get(ref);
    if (running) return running;
    const upload = this.put(ref).finally(() => this.uploads.delete(ref));
    this.uploads.set(ref, upload);
    return upload;
  }

  private async put(ref: BlobRef): Promise<void> {
    const bytes = await this.store.read(ref);
    if (!bytes) return;
    await this.remote.call(this.remote.url(`/api/sync/blobs/${blobHex(ref)}`), {
      method: "PUT", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array(bytes),
    }, BLOB_TIMEOUT_MS);
    this.present.add(ref);
  }
}
