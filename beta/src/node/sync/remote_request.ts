/** One request of a device to its remote, and the names of its failures. */

export class LocalSyncError extends Error {
  /** The HTTP status of the remote's own refusal, for the callers that tell refusals apart. */
  remoteStatus?: number;
  constructor(readonly status: number, readonly code: string, message: string, readonly limitBytes?: number) { super(message); }
}

const GATEWAY_DOWN = new Set([502, 503, 504]);

export async function request<T>(url: URL, options?: RequestInit, timeoutMs = 15_000): Promise<T> {
  let response: Response;
  let body: T & { code?: string };
  try {
    response = await fetch(url, { ...options, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new LocalSyncError(503, "REMOTE_UNREACHABLE", "The remote could not be reached.");
  }
  // A gateway in front of the remote (tailscale serve, a reverse proxy) answers 502 / 503 / 504
  // while the remote process is down: the remote is unreachable, it has not refused anything.
  if (GATEWAY_DOWN.has(response.status)) {
    throw new LocalSyncError(503, "REMOTE_UNREACHABLE", "The remote could not be reached.");
  }
  if (response.status === 413) {
    // Proxies may return HTML instead of the remote's JSON error.
    const refusal = await response.json().catch(() => null) as { limitBytes?: unknown } | null;
    const limit = refusal?.limitBytes;
    throw new LocalSyncError(413, "PUSH_BODY_TOO_LARGE", "The remote refused the push body size.",
      typeof limit === "number" && Number.isSafeInteger(limit) && limit > 0 ? limit : undefined);
  }
  const refused = (message: string): LocalSyncError =>
    Object.assign(new LocalSyncError(502, "REMOTE_REFUSED", message), { remoteStatus: response.status });
  try {
    body = await response.json() as typeof body;
  } catch (error) {
    if (error instanceof SyntaxError) throw refused("The remote did not return a sync response.");
    throw new LocalSyncError(503, "REMOTE_UNREACHABLE", "The remote could not be reached.");
  }
  if (response.status === 409 && body?.code === "FENCED") {
    throw new LocalSyncError(409, "FENCED", "The remote refused synchronization for this workspace or history.");
  }
  if (!response.ok || !body || typeof body !== "object") throw refused("The remote refused synchronization.");
  return body;
}
