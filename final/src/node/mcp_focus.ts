import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";

export interface McpFocusBinding {
  readonly actorId: string;
  readonly mapId: string;
}

export interface McpFocusCaller {
  readonly binding: McpFocusBinding;
  readonly auxiliary?: boolean;
}

export const MCP_FOCUS_BEARER = "Bearer m3e-focus.";
export const MCP_AUXILIARY_HEADER = "x-m3e-mcp-auxiliary";
export const MCP_FOCUS_TOKEN = /^[A-Za-z0-9_-]{43,128}$/;

/** Only hashes belong to the Beta server configuration. The adapter holds the credential. */
export function loadMcpFocusBindings(raw = process.env.M3E_ORRERY_MCP_BINDINGS): ReadonlyMap<string, McpFocusBinding> {
  const bindings = new Map<string, McpFocusBinding>();
  if (!raw?.trim()) return bindings;
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length > 256) throw new Error();
    const actors = new Set<string>();
    for (const entry of entries) {
      if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3) throw new Error();
      const { actorId, mapId, tokenSha256 } = entry;
      if (typeof actorId !== "string" || !actorId.startsWith("orrery:") || actorId.length > 4096 || actors.has(actorId)
        || typeof mapId !== "string" || !mapId.trim() || mapId.length > 500
        || typeof tokenSha256 !== "string" || !/^[0-9a-f]{64}$/.test(tokenSha256) || bindings.has(tokenSha256)) throw new Error();
      actors.add(actorId);
      bindings.set(tokenSha256, { actorId, mapId });
    }
    return bindings;
  } catch {
    throw new Error("Invalid M3E_ORRERY_MCP_BINDINGS.");
  }
}

/** An unrecognized credential cannot fall back to an anonymous participation. */
export function mcpFocusCaller(req: IncomingMessage, bindings: ReadonlyMap<string, McpFocusBinding>, local: boolean): McpFocusCaller | undefined | null {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith(MCP_FOCUS_BEARER)) return undefined;
  const token = authorization.slice(MCP_FOCUS_BEARER.length);
  if (!local || !MCP_FOCUS_TOKEN.test(token)) return null;
  const binding = bindings.get(createHash("sha256").update(token).digest("hex"));
  return binding ? { binding, auxiliary: req.headers[MCP_AUXILIARY_HEADER] === "1" } : null;
}
