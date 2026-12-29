import { describe, expect, it } from "vitest";
import { apiUrlPath, buildArtifactsPath, buildHomePath, buildLegacyRedirectLocation, buildViewerPath, detectBrowserBasePath, parseViewerLocation, resolveBasePath, withCanonicalQuery } from "../../src/shared/m3e_url";

describe("canonical M3E URLs", () => {
  it("resolves the channel and normalizes explicit prefixes", () => {
    expect(resolveBasePath()).toBe("/m3e");
    expect(resolveBasePath({ M3E_CHANNEL: "final" })).toBe("/m3e");
    expect(resolveBasePath({ M3E_CHANNEL: "BeTa" })).toBe("/m3e/beta");
    expect(resolveBasePath({ M3E_CHANNEL: "beta", M3E_BASE_PATH: " //prefix///m3e/ " })).toBe("/prefix/m3e");
    expect(resolveBasePath({ M3E_CHANNEL: "beta", M3E_BASE_PATH: "" })).toBe("/m3e/beta");
    for (const value of ["/../x", "/x/%2e%2e", "/x\\y", '/x"', "/x?y", "/x#y", "/%252e%252e"]) {
      expect(() => resolveBasePath({ M3E_BASE_PATH: value })).toThrow();
    }
  });
  it("uses the meta before the path and leaves fixture servers at the root", () => {
    expect(detectBrowserBasePath("/m3e/beta/viewer", { querySelector: () => ({ getAttribute: () => "/custom" }) })).toBe("/custom");
    expect(detectBrowserBasePath("/m3e/beta/viewer")).toBe("/m3e/beta");
    expect(detectBrowserBasePath("/m3e/viewer")).toBe("/m3e");
    expect(detectBrowserBasePath("/viewer.html")).toBe("");
    expect(detectBrowserBasePath("/m3extra/viewer")).toBe("");
    expect(apiUrlPath("/m3e/beta/", "/api/maps")).toBe("/m3e/beta/api/maps");
    expect(apiUrlPath("", "/api/maps")).toBe("/api/maps");
  });
  it("round trips targets, encoding each ID separately and accepting trailing slashes", () => {
    for (const base of ["/m3e", "/m3e/beta", "/custom", ""]) {
      expect(buildHomePath(base)).toBe(`${base}/`);
      expect(buildHomePath(base, "a b")).toBe(`${base}/ws/a%20b`);
      expect(buildArtifactsPath(base)).toBe(`${base}/artifacts`);
      expect(buildViewerPath(base)).toBe(`${base}/viewer`);
      for (const workspaceId of [null, "w x"]) for (const scopeId of [null, "s/2"]) {
        const target = { workspaceId, mapId: "日本語", scopeId };
        const pathname = buildViewerPath(base, target);
        for (const suffix of ["", "/"]) expect(parseViewerLocation({ pathname: pathname + suffix }, base)).toMatchObject(target);
      }
    }
  });
  it("ignores query aliases on canonical paths and rejects malformed paths", () => {
    expect(parseViewerLocation({ pathname: "/m3e/viewer", search: "?ws=w&map=m&scope=s&workspaceId=w&localMapId=m&scopeId=s&mode=view&node=n" })).toMatchObject({ workspaceId: null, mapId: null, scopeId: null });
    for (const pathname of ["/m3e/viewer/ws/w", "/m3e/viewer/maps", "/m3e/viewer/maps/m/extra", "/m3e/viewer/maps/%"]) expect(parseViewerLocation({ pathname })).toBeNull();
  });
  it("preserves ephemeral state while changing scope paths or returning to map root", () => {
    const search = "?node=n&surface=tree&access=view&renderer=svg&webglDebug=1&deltaDebug=1&agentPane=1&partial=1&localFsRoot=x&cloud=c&scope=old&map=m&ws=w";
    const path = buildViewerPath("/m3e/beta", { workspaceId: "w", mapId: "m", scopeId: "s" });
    const url = new URL(withCanonicalQuery(path, search), "http://localhost");
    expect(url.pathname).toBe("/m3e/beta/viewer/ws/w/maps/m/scopes/s");
    expect(url.searchParams.get("node")).toBe("n");
    expect([...url.searchParams.keys()]).toHaveLength(10);
    expect(url.searchParams.has("scope")).toBe(false);
    expect(buildViewerPath("/m3e", { mapId: "m", scopeId: null })).toBe("/m3e/viewer/maps/m");
  });
  it("normalizes aliases only in legacy redirects", () => {
    const legacy = new URL("http://localhost/viewer.html?workspaceId=w&localMapId=m&scopeId=s&mode=readonly&cloudMapId=c&localFsPath=%2Ftmp&node=n&unknown=x");
    expect(buildLegacyRedirectLocation(legacy, "/m3e/beta")).toBe("/m3e/beta/viewer/ws/w/maps/m/scopes/s?node=n&access=view&localFsRoot=%2Ftmp&cloud=c");
    for (const mode of ["readonly", "read-only", "viewer", "view"]) expect(buildLegacyRedirectLocation({ pathname: "/m3e/viewer.html", search: `?linkMode=${mode}` }, "/m3e")).toBe("/m3e/viewer?access=view");
    expect(buildLegacyRedirectLocation({ pathname: "/home.html", search: "?workspaceId=w" }, "/m3e")).toBe("/m3e/ws/w");
    expect(buildLegacyRedirectLocation({ pathname: "/m3e/" }, "/m3e")).toBeNull();
    expect(buildLegacyRedirectLocation({ pathname: "/m3e" }, "/m3e")).toBe("/m3e/");
  });
});

// Exercise the real viewer history operation without booting its renderer or a live workspace.
it("updateScopeInUrl replaces the pathname, preserves node/display state, and omits map-root scope", async () => {
  const fs = await import("node:fs");
  const ts = await import("typescript");
  const source = fs.readFileSync(new URL("../../src/browser/viewer.ts", import.meta.url), "utf8");
  const fn = source.match(/function updateScopeInUrl\(scopeId: string\): void \{[\s\S]*?\n\}/)![0];
  const compiled = ts.transpileModule(fn, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  const urls: string[] = [];
  const history = { state: { returnToViewer: true }, replaceState: (_state: unknown, _title: string, url: string) => urls.push(url) };
  const invoke = new Function("scopeView", "STANDALONE_FIXTURE_VIEWER", "BASE_PATH", "viewerLocation", "REQUESTED_MAP_ID", "LOCAL_MAP_ID", "map", "history", "window", "buildViewerPath", "withCanonicalQuery", compiled + "; return updateScopeInUrl;")(
    { active: () => false }, false, "/m3e/beta", { workspaceId: "w" }, "m", "m", { state: { rootId: "root" } }, history,
    { location: { pathname: "/m3e/beta/viewer/ws/w/maps/m", search: "?node=n&renderer=svg&access=view&scope=old&ws=w&map=m" } }, buildViewerPath, withCanonicalQuery,
  );
  invoke("s");
  invoke("root");
  expect(urls).toEqual([
    "/m3e/beta/viewer/ws/w/maps/m/scopes/s?node=n&access=view&renderer=svg",
    "/m3e/beta/viewer/ws/w/maps/m?node=n&access=view&renderer=svg",
  ]);
});
