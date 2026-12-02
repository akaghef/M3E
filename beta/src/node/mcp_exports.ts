import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const MAX_EXPORT_BYTES = 8 * 1024 * 1024;
const RETAIN_MS = 15 * 60 * 1000;
const MAX_FILES = 4;

export interface McpExportFile {
  uri: string;
  name: string;
  mime_type: string;
  bytes: number;
  expires_at: string;
}

/** The descriptor is returned by MCP. Content is opened only by explicit resource read. */
export class McpExports {
  private readonly files = new Map<string, { workspace: string; dir: string; path: string; file: McpExportFile; timer: NodeJS.Timeout }>();
  private readonly cleanup = (): void => {
    for (const uri of this.files.keys()) this.remove(uri);
  };

  write(workspace: string, name: string, mimeType: string, text: string): McpExportFile {
    const bytes = Buffer.byteLength(text);
    if (bytes > MAX_EXPORT_BYTES) throw new RangeError("Export exceeds the byte limit.");
    const id = randomUUID();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-export-"));
    const filename = path.join(dir, "content");
    try { fs.writeFileSync(filename, text, { mode: 0o600, flag: "wx" }); }
    catch (error) { fs.rmSync(dir, { recursive: true, force: true }); throw error; }
    const file = { uri: `m3e://exports/${id}`, name, mime_type: mimeType, bytes, expires_at: new Date(Date.now() + RETAIN_MS).toISOString() };
    const timer = setTimeout(() => this.remove(file.uri), RETAIN_MS).unref();
    if (this.files.size >= MAX_FILES) this.remove(this.files.keys().next().value!);
    if (!this.files.size) process.once("exit", this.cleanup);
    this.files.set(file.uri, { workspace, dir, path: filename, file, timer });
    return file;
  }

  read(workspace: string, uri: string): { file: McpExportFile; text: string } | null {
    const entry = this.files.get(uri);
    if (entry?.workspace !== workspace) return null;
    if (Date.parse(entry.file.expires_at) <= Date.now()) { this.remove(uri); return null; }
    return { file: entry.file, text: fs.readFileSync(entry.path, "utf8") };
  }

  private remove(uri: string): void {
    const entry = this.files.get(uri);
    if (!entry) return;
    this.files.delete(uri);
    if (!this.files.size) process.removeListener("exit", this.cleanup);
    clearTimeout(entry.timer);
    try { fs.rmSync(entry.dir, { recursive: true, force: true }); }
    catch { /* An expired descriptor can no longer resolve its private file. */ }
  }
}
