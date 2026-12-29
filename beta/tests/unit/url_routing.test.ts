import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAppServer } from "../../src/node/start_viewer";

let server: Server;
let dir: string;
let port: number;
beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3e-url-"));
  vi.stubEnv("M3E_DATA_DIR", dir);
  vi.stubEnv("M3E_STORE_DIR", undefined);
  vi.stubEnv("M3E_CLOUD_SYNC", "0");
  vi.stubEnv("M3E_ORRERY_SOURCES", undefined);
  vi.stubEnv("M3E_TAILSCALE_USERS", "reader@example.test");
  vi.stubEnv("M3E_BASE_PATH", undefined);
  vi.stubEnv("M3E_CHANNEL", "final");
  server = createAppServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});
function read(url: string, method = "GET", extra: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path: url, method,
      headers: { Host: "mini.tail1234.ts.net", "Tailscale-User-Login": "reader@example.test", ...extra } }, res => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, text }));
    });
    req.on("error", reject);
    req.end();
  });
}
it("serves all canonical pages with rewritten assets, no base element, and dynamic channel resolution", async () => {
  for (const [channel, base] of [["final", "/m3e"], ["beta", "/m3e/beta"]]) {
    vi.stubEnv("M3E_CHANNEL", channel);
    for (const route of ["/", "/ws/w", "/viewer", "/viewer/", "/viewer/maps/m", "/viewer/maps/m/", "/viewer/maps/m/scopes/s", "/viewer/maps/m/scopes/s/", "/viewer/ws/w/maps/m", "/viewer/ws/w/maps/m/scopes/s/", "/artifacts"]) {
      const response = await read(base + route);
      expect(response.status, route).toBe(200);
      expect(response.text).toContain(`<meta name="m3e-base-path" content="${base}">`);
      expect(response.text).not.toMatch(/<base\b/i);
      expect(response.text).not.toMatch(/(?:href|src)=["']\.\//);
      expect(response.text).toContain(`href="${base}/viewer.css"`);
      expect(response.text).toContain(`href="${base}/"`);
    }
    expect((await read(base)).headers.location).toBe(base + "/");
    expect((await read(base + "/viewer/maps/m", "HEAD")).text).toBe("");
    for (const asset of ["/viewer.css", "/public/m3e-app.png", "/agent-node-session.local.json"]) expect((await read(base + asset)).status).toBe(200);
    expect((await read(base + "/api/mcp/docs?name=glossary")).status).toBe(200);
  }
  expect((await read("/api/mcp/docs?name=glossary")).status).toBe(200);
  vi.stubEnv("M3E_BASE_PATH", "/custom//prefix/");
  expect((await read("/custom/prefix/viewer/maps/m")).status).toBe(200);
  expect((await read("/custom/prefix/api/mcp/docs?name=glossary")).status).toBe(200);
});
it("redirects legacy GET and HEAD requests using 302, including old aliases", async () => {
  const cases = [
    ["/", "/m3e/"], ["/home.html?workspaceId=w", "/m3e/ws/w"], ["/m3e/home.html?ws=w", "/m3e/ws/w"],
    ["/viewer.html?workspaceId=w&localMapId=m&scopeId=s&linkMode=read-only&node=n&cloudMapId=c&localFsPath=x", "/m3e/viewer/ws/w/maps/m/scopes/s?node=n&access=view&localFsRoot=x&cloud=c"],
    ["/m3e/viewer.html?mode=viewer", "/m3e/viewer?access=view"],
    ["/artifacts.html", "/m3e/artifacts"], ["/m3e/artifacts.html", "/m3e/artifacts"],
  ];
  for (const [input, expected] of cases) for (const method of ["GET", "HEAD"]) {
    expect(await read(input!, method)).toMatchObject({ status: 302, headers: { location: expected } });
  }
});
it("denies unauthorized login and foreign Origin before any routing or redirect", async () => {
  for (const route of ["/", "/viewer.html", "/m3e/viewer/maps/m", "/m3e/api/mcp/docs?name=glossary", "/api/mcp/docs?name=glossary"]) {
    expect((await read(route, "GET", { "Tailscale-User-Login": "denied@example.test" })).status).toBe(403);
    expect((await read(route, "GET", { Origin: "https://foreign.example" })).status).toBe(403);
  }
  expect((await read("/m3e/api/maps/new", "POST", { Origin: "https://foreign.example" })).status).toBe(403);
});

it("keeps host normalization before legacy routing and exempts prefixed APIs", async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  vi.stubEnv("M3E_TAILSCALE_USERS", undefined);
  server = createAppServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
  const headers = { Host: `127.0.0.1:${port}` };
  expect(await read("/viewer.html?map=m", "GET", headers)).toMatchObject({ status: 302, headers: { location: `http://localhost:${port}/viewer.html?map=m` } });
  expect((await read("/m3e/api/mcp/docs?name=glossary", "GET", headers)).status).toBe(200);
});

it("serves built assets and node_modules through the prefix", async () => {
  for (const asset of ["/dist/browser/home.js", "/node_modules/@joint/core/dist/joint.min.js"]) {
    expect((await read("/m3e" + asset)).status).toBe(200);
  }
  vi.stubEnv("M3E_BASE_PATH", "/");
  expect((await read("/")).status).toBe(200);
  vi.stubEnv("M3E_BASE_PATH", "/../invalid");
  expect((await read("/")).status).toBe(500);
});
