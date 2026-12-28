/** Canonical HTTP URLs. Shared by the server and browser; no Node dependencies. */
export function normalizeBasePath(value: string): string {
  const raw = value.trim();
  let decoded: string;
  try { decoded = decodeURIComponent(raw); } catch { throw new Error("Invalid M3E base path"); }
  if (decoded.includes("..") || /[\\?#\s<>"']/.test(decoded) || /%/.test(decoded)) {
    throw new Error("Invalid M3E base path");
  }
  return ("/" + raw).replace(/\/{2,}/g, "/").replace(/\/$/, "");
}

export function resolveBasePath(env: { M3E_BASE_PATH?: string; M3E_CHANNEL?: string } = {}): string {
  if (env.M3E_BASE_PATH?.trim()) return normalizeBasePath(env.M3E_BASE_PATH);
  return env.M3E_CHANNEL?.toLowerCase() === "beta" ? "/m3e/beta" : "/m3e";
}

/** Structural types keep this module usable in Node's non-DOM compilation. */
type BrowserDocument = { querySelector(selector: string): { getAttribute(name: string): string | null } | null };
export function detectBrowserBasePath(
  pathname = (globalThis as { location?: { pathname: string } }).location?.pathname ?? "",
  doc = (globalThis as { document?: BrowserDocument }).document,
): string {
  const meta = doc?.querySelector('meta[name="m3e-base-path"]')?.getAttribute("content");
  if (meta != null) return normalizeBasePath(meta);
  return /^\/m3e\/beta(?:\/|$)/.test(pathname) ? "/m3e/beta"
    : /^\/m3e(?:\/|$)/.test(pathname) ? "/m3e" : "";
}

export function apiUrlPath(basePath: string, path: string): string {
  return normalizeBasePath(basePath) + "/" + path.replace(/^\/+/, "");
}

/** Browser request/asset paths also work on standalone fixture servers. */
export function browserUrlPath(path: string): string {
  return apiUrlPath(detectBrowserBasePath(), path);
}

export function buildHomePath(basePath: string, workspaceId?: string | null): string {
  return normalizeBasePath(basePath) + (workspaceId ? `/ws/${encodeURIComponent(workspaceId)}` : "/");
}
export function buildArtifactsPath(basePath: string): string {
  return normalizeBasePath(basePath) + "/artifacts";
}
export interface ViewerTarget { workspaceId?: string | null; mapId?: string | null; scopeId?: string | null }
export function buildViewerPath(basePath: string, target: ViewerTarget = {}): string {
  let result = normalizeBasePath(basePath) + "/viewer";
  if (!target.mapId) return result;
  if (target.workspaceId) result += `/ws/${encodeURIComponent(target.workspaceId)}`;
  result += `/maps/${encodeURIComponent(target.mapId)}`;
  if (target.scopeId) result += `/scopes/${encodeURIComponent(target.scopeId)}`;
  return result;
}

export const CANONICAL_QUERY_KEYS = ["node", "surface", "access", "renderer", "webglDebug", "deltaDebug", "agentPane", "partial", "localFsRoot", "cloud", "network", "testRun"] as const;
export function canonicalQuery(search: string | URLSearchParams): URLSearchParams {
  const source = new URLSearchParams(search);
  const result = new URLSearchParams();
  for (const key of CANONICAL_QUERY_KEYS) {
    const value = source.get(key);
    if (value !== null && (key !== "access" || value === "view" || value === "edit")) result.set(key, value);
  }
  return result;
}
export function withCanonicalQuery(path: string, search: string | URLSearchParams): string {
  const query = canonicalQuery(search).toString();
  return path + (query ? `?${query}` : "");
}

export function stripBasePath(pathname: string, basePath: string): string | null {
  const base = normalizeBasePath(basePath);
  return pathname === base ? "" : pathname.startsWith(base + "/") ? pathname.slice(base.length) : null;
}
export function parseViewerLocation(
  location: { pathname: string; search?: string },
  basePath = detectBrowserBasePath(location.pathname),
): (ViewerTarget & { query: URLSearchParams }) | null {
  const path = stripBasePath(location.pathname, basePath);
  if (path == null) return null;
  const match = /^\/viewer(?:\/ws\/([^/]+))?(?:\/maps\/([^/]+)(?:\/scopes\/([^/]+))?)?\/?$/.exec(path);
  if (!match || (match[1] && !match[2])) return null;
  try {
    return { workspaceId: match[1] ? decodeURIComponent(match[1]) : null,
      mapId: match[2] ? decodeURIComponent(match[2]) : null,
      scopeId: match[3] ? decodeURIComponent(match[3]) : null,
      query: canonicalQuery(location.search ?? "") };
  } catch { return null; }
}

/** Only the server calls this: legacy aliases never enter canonical browser parsing. */
export function buildLegacyRedirectLocation(location: { pathname: string; search?: string }, basePath: string): string | null {
  const path = stripBasePath(location.pathname, basePath) ?? location.pathname;
  const query = new URLSearchParams(location.search ?? "");
  const first = (...keys: string[]) => keys.map(key => query.get(key)?.trim()).find(Boolean);
  if (location.pathname === basePath && basePath) return withCanonicalQuery(buildHomePath(basePath), query);
  if ((location.pathname === "/" && basePath !== "") || path === "/home.html") return buildHomePath(basePath, first("ws", "workspaceId"));
  if (path === "/artifacts.html") return buildArtifactsPath(basePath);
  if (path !== "/viewer.html") return null;
  const result = canonicalQuery(query);
  const access = first("access", "mode", "linkMode")?.toLowerCase();
  if (access && ["view", "readonly", "read-only", "viewer"].includes(access)) result.set("access", "view");
  else if (access === "edit") result.set("access", "edit");
  for (const [key, alias] of [["localFsRoot", "localFsPath"], ["cloud", "cloudMapId"]]) {
    const value = first(key!, alias!);
    if (value) result.set(key!, value);
  }
  return withCanonicalQuery(buildViewerPath(basePath, {
    workspaceId: first("ws", "workspaceId"), mapId: first("map", "localMapId"), scopeId: first("scope", "scopeId"),
  }), result);
}
