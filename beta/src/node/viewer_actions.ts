import { execFile } from "node:child_process";
import { lstatSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import os from "node:os";
import path from "node:path";
import { isLocalObservationRequest } from "./orrery_api";

type Action = { key: string; label: string; hint: string; submit: string; input: boolean };
type Catalog = { label: string; actions: Action[] };
type Invoke = (verb: "list" | "run", input?: {key: string; text: string}) => Promise<any>;

// Only the local user's installation selects a program. Never use map data,
// project configuration, PATH lookup or request parameters as an executable.
function installed(): Invoke | undefined {
  if (process.env.M3E_VIEWER_ACTIONS !== "1") return;
  const program = path.join(os.homedir(), ".config", "m3e", "viewer-actions");
  try {
    const st = lstatSync(program);
    if (!st.isFile() || st.uid !== process.getuid?.() || (st.mode & 0o022) || !(st.mode & 0o100)) return;
  } catch { return; }
  return (verb, input) => new Promise((resolve, reject) => {
    const child = execFile(program, [verb], { cwd: os.homedir(), timeout: verb === "list" ? 5000 : 120000,
      maxBuffer: 64 * 1024, env: { HOME: os.homedir(), PATH: process.env.PATH, LANG: process.env.LANG } },
    (err, out) => {
      if (err) return reject(err);
      try { resolve(JSON.parse(out)); } catch (error) { reject(error); }
    });
    child.stdin?.on("error", reject);
    child.stdin?.end(input ? JSON.stringify(input) : "");
  });
}

export function createViewerActions(invoke: Invoke | undefined = installed()) {
  let running = false;
  return async (req: IncomingMessage, body: () => Promise<string>, send: (code: number, data: unknown) => void) => {
    if (!isLocalObservationRequest(req) || req.headers["x-m3e-action"] !== "viewer") return send(403, {});
    const post = req.method === "POST";
    if (!post && req.method !== "GET") return send(405, {});
    if (post && (!req.headers.origin || req.headers["content-type"] !== "application/json")) return send(403, {});
    if (!invoke) return send(post ? 404 : 200, { actions: [] });
    try {
      const catalog: Catalog = await invoke("list");
      if (!Array.isArray(catalog.actions)) throw Error();
      if (!post) return send(200, catalog);
      const { key, text } = JSON.parse(await body());
      const action = catalog.actions.find(a => a.key === key);
      if (!action || typeof text !== "string" || text.length > 4000 ||
        (action.input ? !text.trim() : text !== "")) return send(400, {message:"操作と入力を確認してください"});
      if (running) return send(409, {message:"前の操作を処理中です"});
      running = true;
      try {
        const result = await invoke("run", { key: action.key, text });
        if (typeof result.ok !== "boolean" || typeof result.message !== "string") throw Error();
        send(result.ok ? 200 : 422, {ok: result.ok, message: result.message});
      } finally { running = false; }
    } catch {
      send(502, { message: post ? "実行結果を確認できません。履歴を確認してください" : "操作を取得できません" });
    }
  };
}
