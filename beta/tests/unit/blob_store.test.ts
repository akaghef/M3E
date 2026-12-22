import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { blobHex, blobRefOfHex, type BlobRef } from "../../src/shared/blob_ref";
import { blobStoreFor } from "../../src/node/blob/blob_store";

const directories: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-blob-"));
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

function refOf(bytes: Buffer): BlobRef {
  const ref = blobRefOfHex(createHash("sha256").update(bytes).digest("hex"));
  if (!ref) throw new Error("hash was not a blob name");
  return ref;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const dir of directories.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

it("creates no folder until the first write, then stores by sha256/2/62", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const missing = refOf(Buffer.from("not stored"));
  expect(store.has(missing)).toBe(false);
  expect(await store.read(missing)).toBeNull();
  expect(fs.existsSync(path.join(dir, "blobs"))).toBe(false);

  const bytes = Buffer.from("png-bytes");
  const ref = await store.write(bytes);
  expect(ref).toBe(refOf(bytes));
  const hex = blobHex(ref);
  const file = path.join(dir, "blobs", "sha256", hex.slice(0, 2), hex.slice(2));
  expect(fs.readFileSync(file).equals(bytes)).toBe(true);
  expect(store.has(ref)).toBe(true);
  expect((await store.read(ref))?.equals(bytes)).toBe(true);
});

it("returns one store per data directory", () => {
  const dir = tempDir();
  const other = tempDir();
  expect(blobStoreFor(dir)).toBe(blobStoreFor(path.join(dir, ".")));
  expect(blobStoreFor(dir)).not.toBe(blobStoreFor(other));
});

it("refuses an expected hash that differs before creating anything", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const wrong = blobRefOfHex("ab".repeat(32));
  if (!wrong) throw new Error("fixture ref");
  await expect(store.write(Buffer.from("bytes"), wrong)).rejects.toMatchObject({ code: "HASH_MISMATCH" });
  expect(fs.existsSync(path.join(dir, "blobs"))).toBe(false);
});

it("accepts an expected hash that matches and does not write an existing blob again", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const bytes = Buffer.from("already there");
  const ref = await store.write(bytes);
  expect(await store.write(bytes, ref)).toBe(ref);
  const hex = blobHex(ref);
  const file = path.join(dir, "blobs", "sha256", hex.slice(0, 2), hex.slice(2));
  fs.writeFileSync(file, Buffer.from("stale"));
  expect(store.has(ref)).toBe(true);
  expect(await store.write(bytes)).toBe(ref);
  expect(fs.readFileSync(file).equals(Buffer.from("stale"))).toBe(true);
});

it("syncs a temporary file in the target directory, renames it, and syncs the directory", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const synced: string[] = [];
  const open = fs.promises.open.bind(fs.promises);
  vi.spyOn(fs.promises, "open").mockImplementation(async (file, flags, mode) => {
    const handle = await open(file, flags, mode);
    const sync = handle.sync.bind(handle);
    handle.sync = async () => {
      synced.push(String(file));
      await sync();
    };
    return handle;
  });
  const bytes = Buffer.from("durable");
  const ref = await store.write(bytes);
  const hex = blobHex(ref);
  const directory = path.join(dir, "blobs", "sha256", hex.slice(0, 2));
  expect(synced).toHaveLength(2);
  expect(path.dirname(synced[0]!)).toBe(directory);
  expect(path.basename(synced[0]!)).toMatch(/^\..+\.tmp$/);
  expect(synced[1]).toBe(directory);
  expect(filesUnder(directory).some((file) => file.endsWith(".tmp"))).toBe(false);
  expect(fs.readFileSync(path.join(directory, hex.slice(2))).equals(bytes)).toBe(true);
});

it("syncs the directory on Windows, which refuses it on a handle that only reads", async () => {
  const store = blobStoreFor(tempDir());
  const open = fs.promises.open.bind(fs.promises);
  const synced: string[] = [];
  vi.stubGlobal("process", Object.create(process, { platform: { value: "win32" } }));
  vi.spyOn(fs.promises, "open").mockImplementation(async (file, flags, mode) => {
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isDirectory()) return open(file, flags, mode);
    const sync = async () => {
      if (flags !== "r+") throw Object.assign(new Error("EPERM: operation not permitted, fsync"), { code: "EPERM" });
      synced.push(path.basename(String(file)));
    };
    return { sync, close: async () => undefined } as unknown as fs.promises.FileHandle;
  });
  const ref = await store.write(Buffer.from("windows"));
  expect(synced).toEqual([blobHex(ref).slice(0, 2)]);
});

it("removes the temporary file when the rename fails", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  vi.spyOn(fs.promises, "rename").mockRejectedValue(new Error("disk full"));
  await expect(store.write(Buffer.from("orphan"))).rejects.toThrow("disk full");
  expect(filesUnder(path.join(dir, "blobs"))).toEqual([]);
});

it("lets two writes of the same bytes succeed together", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const bytes = randomBytes(64 * 1024);
  let opens = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const open = fs.promises.open.bind(fs.promises);
  vi.spyOn(fs.promises, "open").mockImplementation(async (file, flags, mode) => {
    if (flags === "w") {
      opens += 1;
      await gate;
    }
    return open(file, flags, mode);
  });
  const pending = Promise.all([store.write(bytes), store.write(bytes)]);
  try {
    await vi.waitFor(() => {
      if (opens < 2) throw new Error(`waiting for both writes, saw ${opens}`);
    });
  } finally {
    release();
  }
  const [first, second] = await pending;
  expect(first).toBe(refOf(bytes));
  expect(second).toBe(first);
  expect((await store.read(first))?.equals(bytes)).toBe(true);
  expect(filesUnder(path.join(dir, "blobs")).filter((file) => file.endsWith(".tmp"))).toEqual([]);
});

it("moves a file aside when its bytes do not match its name, then accepts the right bytes", async () => {
  const dir = tempDir();
  const store = blobStoreFor(dir);
  const bytes = Buffer.from("correct");
  const ref = await store.write(bytes);
  const hex = blobHex(ref);
  const file = path.join(dir, "blobs", "sha256", hex.slice(0, 2), hex.slice(2));
  fs.writeFileSync(file, Buffer.from("tampered"));
  expect(store.has(ref)).toBe(true);
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await store.read(ref)).toBeNull();
  expect(logged).toHaveBeenCalledTimes(1);
  expect(String(logged.mock.calls[0]?.[0])).not.toMatch(/\n/);
  expect(fs.existsSync(file)).toBe(false);
  expect(fs.existsSync(`${file}.broken`)).toBe(true);
  expect(store.has(ref)).toBe(false);
  expect(await store.write(bytes)).toBe(ref);
  expect((await store.read(ref))?.equals(bytes)).toBe(true);
});
