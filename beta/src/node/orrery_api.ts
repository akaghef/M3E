import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { isIP } from "node:net";
import type { OrreryDeltaFrame } from "../shared/orrery_fold";
import type { OrrerySnapshotReader } from "../shared/orrery_seam_interface";

function isLoopback(address: string): boolean {
  const ipv4 = address.startsWith("::ffff:") ? address.slice(7) : address;
  return address === "::1" || (isIP(ipv4) === 4 && ipv4.startsWith("127."));
}

/** Private observations are local-only; LAN and proxy publication are not supported. */
export function isLocalObservationRequest(req: IncomingMessage): boolean {
  if (!isLoopback(req.socket.remoteAddress ?? "")) return false;
  const host = req.headers.host;
  if (!host || /[\s/@\\?#]/.test(host)) return false;
  try {
    const url = new URL(`http://${host}`);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (hostname !== "localhost" && !isLoopback(hostname)) return false;
    if (Number(url.port || 80) !== req.socket.localPort) return false;
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== url.origin) return false;
    const site = req.headers["sec-fetch-site"];
    return site === undefined || site === "same-origin" || site === "none";
  } catch { return false; }
}

/** Server-owned SSE clients; shutdown closes streams before Server.close waits for them. */
export function createOrreryApi(reader: OrrerySnapshotReader) {
  const clients = new Set<() => void>();
  let closed = false;
  function close(): void { closed = true; for (const cleanup of [...clients]) cleanup(); reader.close(); }
  return {
    close,
    attach(server: Server): void {
      const originalClose = server.close;
      server.close = function (...args: Parameters<Server["close"]>) { close(); return originalClose.apply(this, args); };
      server.once("close", close);
    },
    handle(req: IncomingMessage, res: ServerResponse): boolean {
      const url = new URL(req.url ?? "/", "http://localhost");
      const pathname = url.pathname;
      if (!pathname.startsWith("/api/orrery/")) return false;
      const json = (status: number, value: unknown) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(value)); };
      if (!isLocalObservationRequest(req)) { json(403, { error: "orrery_local_only" }); return true; }
      if (req.method !== "GET") { res.setHeader("Allow", "GET"); json(405, { error: "orrery_read_only" }); return true; }
      if (!["/api/orrery/runtime", "/api/orrery/events", "/api/orrery/messages"].includes(pathname)) { json(404, { error: "orrery_endpoint_unavailable" }); return true; }
      if (closed) { json(503, { error: "orrery_closed" }); return true; }
      if (pathname === "/api/orrery/runtime") { json(200, reader.snapshot()); return true; }
      if (pathname === "/api/orrery/messages") {
        const actorId = url.searchParams.get("actor"), peerId = url.searchParams.get("peer") ?? undefined;
        const before = url.searchParams.get("before") ?? undefined, limit = Number(url.searchParams.get("limit") ?? 50);
        if (!actorId || (before !== undefined && !Number.isFinite(Date.parse(before))) || !Number.isInteger(limit) || limit < 1 || limit > 200) { json(400, { error: "orrery_invalid_query" }); return true; }
        if (!reader.messages) { json(404, { error: "orrery_messages_unsupported" }); return true; }
        const messages = reader.messages({ actorId, peerId, before, limit });
        if (messages) json(200, { messages }); else json(503, { error: "orrery_messages_unavailable" });
        return true;
      }
      if (clients.size >= 64) { json(503, { error: "orrery_client_limit" }); return true; }
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      let stopped = false;
      let unsubscribe = () => {};
      const cleanup = () => { if (stopped) return; stopped = true; clearInterval(heartbeat); unsubscribe(); clients.delete(cleanup); res.end(); };
      const write = (event: string, data: unknown, id?: string) => {
        if (stopped) return;
        // Disconnect slow consumers instead of retaining an unbounded event queue.
        if (res.writableLength > 1024 * 1024) { cleanup(); return; }
        res.write(`${id === undefined ? "" : `id: ${id}\n`}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      const heartbeat = setInterval(() => { if (!res.write(": heartbeat\n\n")) cleanup(); }, 15000);
      heartbeat.unref();
      clients.add(cleanup);
      res.once("close", cleanup);
      res.once("error", cleanup);
      // A reader that asks for changes continues from its own position; the browser repeats it as Last-Event-ID.
      const deltas = url.searchParams.get("changes") === "1" ? reader.deltas : undefined;
      if (!deltas) {
        unsubscribe = reader.subscribe(snapshot => write("snapshot", snapshot));
        write("snapshot", reader.snapshot());
        return true;
      }
      const at = ({ epoch, seq }: { epoch: string; seq: number }) => `${epoch}:${seq}`;
      const delta = (frame: OrreryDeltaFrame) => write("delta", frame, at(frame));
      const last = /^([\w-]{1,64}):(\d{1,15})$/.exec(String(req.headers["last-event-id"] ?? ""));
      const missed = last && deltas.since({ epoch: last[1], seq: Number(last[2]) });
      if (missed) missed.forEach(delta); else write("snapshot", reader.snapshot(), at(deltas.position()));
      unsubscribe = deltas.subscribe(delta);
      return true;
    },
  };
}
