// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { addLocalSyncToolbar } from "../../src/browser/local_sync_toolbar";

afterEach(() => {
  window.dispatchEvent(new Event("pagehide"));
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a slow status read cannot hide a pull result or conflate unconfirmed and unsent edits", async () => {
  vi.useFakeTimers();
  const status = (unsent: number, outcomeUnknown = 0, waitingForResult = 0) => Response.json({
    mode: "local", remote: { state: "ok" }, unsent, outcomeUnknown, waitingForResult, conflicts: 0,
  });
  let respond!: (value: Response) => void;
  const late = new Promise<Response>(resolve => { respond = resolve; });
  const request = vi.fn().mockResolvedValueOnce(status(3)).mockReturnValueOnce(late)
    .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(status(3, 1, 1));
  vi.stubGlobal("fetch", request);
  const bar = document.createElement("div");
  await addLocalSyncToolbar(bar, async () => true);
  await vi.advanceTimersByTimeAsync(3000);
  expect(request).toHaveBeenCalledTimes(2);
  bar.querySelectorAll("button")[1]!.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(request.mock.calls[2][0]).toMatch(/\/local\/pull$/);
  const current = "Online · 1 unsent · 1 outcome unknown · 1 waiting · 0 conflicts";
  expect(bar.textContent).toContain(current);
  respond(status(3));
  await vi.advanceTimersByTimeAsync(0);
  expect(bar.textContent).toContain(current);
});
