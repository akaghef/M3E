/** @vitest-environment jsdom */

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { NodeAttributionPanel } from "../../src/browser/node_attribution_panel";

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  root?.unmount();
  host?.remove();
  root = undefined;
  host = undefined;
  vi.unstubAllGlobals();
});

async function renderPanel(nodeId: string, savedAt = "t0"): Promise<HTMLDivElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(React.createElement(NodeAttributionPanel, { mapId: "map_a", nodeId, savedAt }));
  });
  return host;
}

it("shows the account name from the viewer route and leaves raw ids off the inspector", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(String(url));
    return new Response(JSON.stringify({
      ok: true,
      lastEdit: { displayName: "Ada Lovelace", committedAt: "2026-12-02T01:02:03.000Z", issuer: "acct_ada" },
      created: null,
      nodeId: "n_child",
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  const panel = await renderPanel("n_child");
  await act(async () => {
    await Promise.resolve();
  });
  expect(calls).toEqual(["/api/maps/map_a/nodes/n_child/attribution"]);
  expect(panel.textContent).toContain("Last edited");
  expect(panel.textContent).toContain("Ada Lovelace");
  expect(panel.textContent).toContain("Created");
  expect(panel.textContent).toContain("Unavailable");
  expect(panel.textContent).not.toMatch(/acct_|n_child|map_a/);
});

it("renders nothing and does not fetch when no node is selected", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const panel = await renderPanel("");
  expect(panel.textContent).toBe("");
  expect(fetchMock).not.toHaveBeenCalled();
});
