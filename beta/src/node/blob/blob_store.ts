// Bytes of images, named by their SHA-256, beside the database.
// Layout: <data directory>/blobs/sha256/<2 digits>/<62 digits>.
import { createHash, randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import { blobHex, blobRefOfHex, type BlobRef } from "../../shared/blob_ref";

class HashMismatchError extends Error {
  readonly code = "HASH_MISMATCH";
  constructor() {
    super("The bytes do not match the expected blob.");
    this.name = "HashMismatchError";
  }
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function writeAll(handle: fs.promises.FileHandle, bytes: Buffer): Promise<void> {
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.length - offset);
    if (bytesWritten <= 0) throw new Error("The blob could not be written.");
    offset += bytesWritten;
  }
}

/** fsync the directory so the renamed entry survives a crash. Windows does it only through a handle that may write. */
async function syncDirectory(directory: string): Promise<void> {
  const handle = await fs.promises.open(directory, process.platform === "win32" ? "r+" : "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export class BlobStore {
  constructor(private readonly root: string) {}

  /** The file's existence only. The bytes are not hashed. */
  has(ref: BlobRef): boolean {
    return fs.existsSync(this.file(blobHex(ref)));
  }

  /**
   * The stored bytes, or null when the file is absent.
   * A file whose bytes do not hash to its name is renamed to `<name>.broken`
   * and treated as absent, so a later write can put the right bytes back.
   */
  async read(ref: BlobRef): Promise<Buffer | null> {
    const file = this.file(blobHex(ref));
    let bytes: Buffer;
    try {
      bytes = await fs.promises.readFile(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    if (sha256(bytes) === blobHex(ref)) return bytes;
    try {
      await fs.promises.rename(file, `${file}.broken`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    console.error(`blob ${ref} does not match its name and was moved aside`);
    return null;
  }

  /**
   * Store `bytes` under their SHA-256. An `expected` reference that names
   * different bytes throws `HASH_MISMATCH` before any directory is created.
   * A blob that is already stored is left untouched.
   */
  async write(bytes: Buffer, expected?: BlobRef): Promise<BlobRef> {
    const ref = blobRefOfHex(sha256(bytes));
    if (!ref) throw new Error("SHA-256 did not produce a blob name.");
    if (expected !== undefined && expected !== ref) throw new HashMismatchError();
    const destination = this.file(blobHex(ref));
    if (fs.existsSync(destination)) return ref;

    const directory = path.dirname(destination);
    await fs.promises.mkdir(directory, { recursive: true });
    if (fs.existsSync(destination)) return ref;

    const temporary = path.join(directory, `.${blobHex(ref)}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`);
    let handle: fs.promises.FileHandle | undefined;
    try {
      handle = await fs.promises.open(temporary, "w");
      try {
        await writeAll(handle, bytes);
        await handle.sync();
      } finally {
        await handle.close();
        handle = undefined;
      }
      try {
        await fs.promises.rename(temporary, destination);
      } catch (error) {
        // The other writer of these same bytes won the race.
        if (fs.existsSync(destination)) {
          await fs.promises.rm(temporary, { force: true });
          return ref;
        }
        throw error;
      }
      await syncDirectory(directory);
      return ref;
    } catch (error) {
      if (handle) await handle.close().catch(() => undefined);
      await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private file(hex: string): string {
    return path.join(this.root, "sha256", hex.slice(0, 2), hex.slice(2));
  }
}

const stores = new Map<string, BlobStore>();

/** One store for each data directory. The bytes live in its `blobs` folder. */
export function blobStoreFor(dataDir: string): BlobStore {
  const key = path.resolve(dataDir);
  let store = stores.get(key);
  if (!store) {
    store = new BlobStore(path.join(key, "blobs"));
    stores.set(key, store);
  }
  return store;
}
