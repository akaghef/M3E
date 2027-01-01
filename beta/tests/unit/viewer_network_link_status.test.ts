// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/viewer.html?surface=agent-network&renderer=svg"}
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { afterEach, expect, it, vi } from "vitest";
import type { OrrerySnapshot } from "../../src/shared/orrery_seam_interface";

const { clickLink } = createRequire(import.meta.url)("../paint_scene.js");

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("keeps the selected Agent Network communication through redraw and the status timeout", async () => {
  vi.useFakeTimers();
  document.body.innerHTML = new DOMParser().parseFromString(readFileSync(__dirname + '/../../viewer.html', 'utf8'), 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({matches:false, addEventListener(){}, removeEventListener(){}}));
  vi.stubGlobal('ResizeObserver', class {observe(){} unobserve(){} disconnect(){}});
  vi.stubGlobal('EventSource', class {addEventListener(){} close(){}});
  vi.stubGlobal('BroadcastChannel', class {postMessage(){} close(){}});
  vi.stubGlobal('CSS', {escape:(x:string)=>x, supports:()=>false});
  vi.stubGlobal('Path2D', class { constructor(_path?: string) {} });
  Object.defineProperty(SVGElement.prototype, 'getBBox', {value:()=>({x:0,y:0,width:100,height:40}), configurable:true});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => new Proxy({
    measureText: (text: string) => ({width: String(text).length * 8}),
    clearRect() {},
    fillText() {},
    canvas: {width: 300, height: 150},
  }, {
    get(target, key) {
      if (key in target) return (target as Record<PropertyKey, unknown>)[key];
      return () => {};
    },
    set() { return true; },
  }) as any);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:1200,bottom:800,width:1200,height:800,toJSON(){}});
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
  let publish: (snapshot: OrrerySnapshot | null, connected: boolean) => void;
  window.addEventListener("m3e:observe-network", event => {
    publish = (event as CustomEvent).detail.render;
  }, { once: true });
  vi.stubGlobal('VIEWER_TUNING', new Function(ts.transpile(readFileSync(__dirname + '/../../src/browser/viewer.tuning.ts', 'utf8')) + ';return VIEWER_TUNING')());
  const frames = new Map<number, FrameRequestCallback>(); let nextFrame = 0, now = 0;
  vi.stubGlobal('requestAnimationFrame', (fn:FrameRequestCallback) => {frames.set(++nextFrame, fn); return nextFrame;});
  vi.stubGlobal('cancelAnimationFrame', (id:number) => frames.delete(id));
  const frame = () => {const pending=[...frames]; frames.clear(); now+=16; for(const [,fn] of pending) fn(now);};
  await import('../../src/browser/viewer');
  await vi.waitFor(() => expect(document.getElementById('board')?.dataset.ready).toBe('true'));

  const canvas = document.getElementById("canvas")!;
  const status = document.getElementById("status")!;
  const paint = () => (window as unknown as {
    m3ePaintRead(): { direct: boolean; graphLinks: Array<{ id: string; selected: boolean; label: string; progress?: number }> };
  }).m3ePaintRead();
  const flushFrames = () => { for (let step = 0; step < 5; step++) frame(); };
  const clickPaintedLink = async () => {
    const scene = paint();
    expect(scene.direct).toBe(true);
    expect(scene.graphLinks).toHaveLength(1);
    // Reuse the shipped test helper to pick a point on the real rendered path.
    await clickLink({
      waitForFunction: async (check: () => boolean) => expect(check()).toBe(true),
      evaluate: async (read: () => unknown) => read(),
      mouse: { click: async (clientX: number, clientY: number) => {
        const press = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX, clientY });
        canvas.dispatchEvent(press);
        expect(press.defaultPrevented).toBe(true);
      } },
    }, scene.graphLinks[0].id);
    flushFrames();
    expect(paint().graphLinks[0].selected).toBe(true);
  };

  const at = "2026-12-31T00:00:00.000Z";
  const provenance = { sourceId: "mail", hostId: "local", sourceRecordId: "fixture", observedAt: at, revision: "1" };
  const snapshot: OrrerySnapshot = {
    schema: "m3e.orrery.v1", revision: "1", generatedAt: at,
    sources: [{ id: "mail", hostId: "local", state: "connected", observedAt: at, revision: "1" }],
    actors: ["Ada", "Bea"].map(name => ({
      id: name, externalId: name, kind: "ai", name, backend: "codex", rawState: "idle",
      lifecycleState: "idle", observationState: "observed", lastActiveAt: at, capabilities: [], provenance,
    })),
    relations: [], attention: [],
    evidence: [{ id: "initial", sourceActorId: "Ada", targetActorId: "Bea", sentAt: at,
      body: "The full initial communication must outlast redraw and timer.", provenance }],
  };
  const lost = /接続が切れました/;
  const expectStatus = async (expected: string, sentSeconds: string, disconnected: boolean) => {
    await clickPaintedLink();
    for (const elapsed of [0, 3000]) {
      await vi.advanceTimersByTimeAsync(elapsed);
      expect.soft(status.textContent).toContain(expected);
      expect.soft(status.textContent).toMatch(new RegExp(`\\d{2}:\\d{2}:${sentSeconds}\\.000`));
      expect.soft(lost.test(status.textContent ?? "")).toBe(disconnected);
      expect.soft((status.textContent ?? "").includes("最終記録")).toBe(disconnected);
    }
  };

  publish!(snapshot, true);
  flushFrames();
  expect(paint().graphLinks[0].label).not.toBe(snapshot.evidence[0].body);
  await expectStatus("Ada → Bea  The full initial communication must outlast redraw and timer.", "00", false);
  publish!(null, false);
  expect(status.textContent).toMatch(lost);
  await expectStatus("Ada → Bea  The full initial communication must outlast redraw and timer.", "00", true);
  // EventSource dispatches another error on every unsuccessful reconnect.
  publish!(null, false);
  flushFrames();
  expect(status.textContent).toContain("最終記録");
  expect(status.textContent).toContain("Ada → Bea  The full initial communication");
  const recovered = { ...snapshot, evidence: [...snapshot.evidence, {
    ...snapshot.evidence[0], id: "missed", sourceActorId: "Bea", targetActorId: "Ada",
    sentAt: "2026-12-31T00:00:01.000Z", body: "Published while offline.",
  }] };
  publish!(recovered, true);
  expect(paint().graphLinks[0].progress).toBeUndefined();
  await expectStatus("Bea → Ada  Published while offline.", "01", false);
  publish!(recovered, true);
  expect(paint().graphLinks[0].progress).toBeUndefined();
  publish!({ ...recovered, evidence: [...recovered.evidence, {
    ...recovered.evidence[1], id: "new", sentAt: "2026-12-31T00:00:02.000Z", body: "Published after recovery.",
  }] }, true);
  frame();
  expect(paint().graphLinks[0].progress).toBeDefined();
});
