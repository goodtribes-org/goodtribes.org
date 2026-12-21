// One way to serve a Server-Sent Events stream (#755).
//
// The routes used to clean up only in the stream's cancel(), which Next
// doesn't call when the browser goes away. A closed tab, a lost phone signal
// or a proxy dropping an idle connection left the listener, the stream and
// the Redis subscription alive until the 45-minute safety timeout, and the
// pods ran out of memory first (exit 139, several times a day). Now:
// - the request's own abort signal ends the stream,
// - a heartbeat every 25 s keeps proxies from dropping a quiet connection
//   and finds a dead one (a write that fails ends the stream),
// - everything is torn down once, whichever comes first.

const HEARTBEAT_MS = 25_000;
const SAFETY_TIMEOUT_MS = 45 * 60_000;

export type SseSend = (chunk: string) => void;
/** Starts the stream's work; returns how to stop it (unsubscribe). */
export type SseOpen = (send: SseSend) => Promise<(() => void) | void> | (() => void) | void;

export const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  "X-Accel-Buffering": "no",
  Connection: "keep-alive",
} as const;

export function sseResponse(request: Request, open: SseOpen, opts: { heartbeatMs?: number; safetyTimeoutMs?: number } = {}): Response {
  const encoder = new TextEncoder();
  let closed = false;
  let teardown: (() => void) | void = undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let safety: ReturnType<typeof setTimeout> | undefined;
  let close: () => void = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: SseSend = (chunk) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      close = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(safety);
        request.signal.removeEventListener("abort", close);
        try {
          teardown?.();
        } catch {}
        try {
          controller.close();
        } catch {}
      };

      if (request.signal.aborted) return close();
      request.signal.addEventListener("abort", close);
      send(": connected\n\n");
      heartbeat = setInterval(() => send(": ping\n\n"), opts.heartbeatMs ?? HEARTBEAT_MS);
      safety = setTimeout(() => {
        send("event: close\ndata: reconnect\n\n");
        close();
      }, opts.safetyTimeoutMs ?? SAFETY_TIMEOUT_MS);

      try {
        teardown = await open(send);
      } catch {
        return close();
      }
      // Gone while the stream was starting (a database catch-up): stop now.
      if (closed) {
        try {
          teardown?.();
        } catch {}
      }
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
