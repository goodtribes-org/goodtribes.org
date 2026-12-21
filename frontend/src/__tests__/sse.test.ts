/** @jest-environment node */
import { sseResponse } from "@/lib/sse";

// #755: a stream must stop its work when the browser goes away, not 45
// minutes later. Next doesn't call cancel() on a disconnect; the request's
// abort signal is what tells us.
const tick = () => new Promise((r) => setTimeout(r, 0));

async function readSome(res: Response) {
  const reader = res.body!.getReader();
  const { value } = await reader.read();
  return { reader, first: new TextDecoder().decode(value) };
}

describe("sseResponse", () => {
  it("stops the work when the request is aborted", async () => {
    const ac = new AbortController();
    const teardown = jest.fn();
    const res = sseResponse(new Request("http://x/sse", { signal: ac.signal }), () => teardown);
    const { first } = await readSome(res);
    expect(first).toBe(": connected\n\n");
    await tick();
    expect(teardown).not.toHaveBeenCalled();
    ac.abort();
    await tick();
    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it("stops work that started after the request was already gone", async () => {
    const ac = new AbortController();
    const teardown = jest.fn();
    let release!: () => void;
    const res = sseResponse(new Request("http://x/sse", { signal: ac.signal }), async () => {
      await new Promise<void>((r) => (release = r));
      return teardown;
    });
    await readSome(res);
    ac.abort();
    release();
    await tick();
    await tick();
    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it("delivers what is sent, sends a heartbeat, and tears down once on cancel", async () => {
    jest.useFakeTimers();
    const teardown = jest.fn();
    let send!: (s: string) => void;
    const res = sseResponse(new Request("http://x/sse"), (s) => {
      send = s;
      return teardown;
    }, { heartbeatMs: 1000 });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    expect(dec.decode((await reader.read()).value)).toBe(": connected\n\n");
    send("event: a\ndata: 1\n\n");
    expect(dec.decode((await reader.read()).value)).toBe("event: a\ndata: 1\n\n");
    jest.advanceTimersByTime(1000);
    expect(dec.decode((await reader.read()).value)).toBe(": ping\n\n");
    await reader.cancel();
    expect(teardown).toHaveBeenCalledTimes(1);
    // Nothing breaks if a late message arrives after the end.
    expect(() => send("event: late\n\n")).not.toThrow();
    expect(teardown).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it("asks the browser to reconnect at the safety timeout", async () => {
    jest.useFakeTimers();
    const teardown = jest.fn();
    const res = sseResponse(new Request("http://x/sse"), () => teardown, { heartbeatMs: 60_000, safetyTimeoutMs: 5000 });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    await reader.read();
    jest.advanceTimersByTime(5000);
    expect(dec.decode((await reader.read()).value)).toBe("event: close\ndata: reconnect\n\n");
    expect((await reader.read()).done).toBe(true);
    expect(teardown).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
