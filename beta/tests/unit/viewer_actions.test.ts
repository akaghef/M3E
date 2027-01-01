import { expect, test, vi } from "vitest";
import { createViewerActions } from "../../src/node/viewer_actions";
import type { IncomingMessage } from "node:http";

test("only a local explicit same-origin command reaches the installed action", async () => {
  const run = vi.fn(async (verb: string) => verb === "list"
    ? {label:"Tools",actions:[{key:"task",input:true}]} : {ok:true,message:"accepted"});
  const api = createViewerActions(run);
  async function request(key = "task", origin = "http://localhost:4173", address = "::1") {
    const req = {method:"POST",socket:{remoteAddress:address,localPort:4173},
      headers:{host:"localhost:4173",origin,"content-type":"application/json","x-m3e-action":"viewer"}} as IncomingMessage;
    let status;
    await api(req, async () => JSON.stringify({key,text:"確認",program:"other"}), code => { status = code; });
    return status;
  }
  expect(await request("task","http://localhost:7777")).toBe(403);
  expect(await request("task",undefined,"192.0.2.9")).toBe(403);
  expect(await request("task","")).toBe(403);
  expect(run).not.toHaveBeenCalled();
  expect(await request("other")).toBe(400);
  expect(await request()).toBe(200);
  expect(run.mock.calls.filter(([verb]) => verb === "run")).toEqual([["run",{key:"task",text:"確認"}]]);
});
