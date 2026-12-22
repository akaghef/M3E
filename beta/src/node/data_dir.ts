// The directory that holds this workspace's files (maps, backups, blobs).
// After compilation this file lives at dist/node/data_dir.js, so the default
// is <beta>/data, the directory start_viewer has always used.
import path from "path";

const DATA_DIR = path.join(path.resolve(__dirname, "..", ".."), "data");

/** `M3E_DATA_DIR` when it is set, including an empty value; otherwise `<beta>/data`. */
export function currentDataDir(): string {
  return process.env.M3E_DATA_DIR ?? DATA_DIR;
}
