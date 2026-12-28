import { EVENT, KEY, type JourneyState } from "@/lib/testJourneyRules";

export const savedToken = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** Starts or ends the coach's company on every page (TestJourneyBox listens). */
export function keepToken(token: string | null) {
  try { if (token) localStorage.setItem(KEY, token); else localStorage.removeItem(KEY); } catch { /* The link itself still works. */ }
  window.dispatchEvent(new Event(EVENT));
}

type Answer = { state: JourneyState } | { error: "gone" | "failed" };
export async function tellServer(token: string, body: Record<string, unknown>): Promise<Answer> {
  try {
    const r = await fetch("/api/provresa", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, token }) });
    if (r.status === 404) return { error: "gone" };
    return r.ok ? await r.json() : { error: "failed" };
  } catch {
    return { error: "failed" };
  }
}
/** For the page someone is just leaving. */
export function tellAndLeave(token: string, body: Record<string, unknown>) {
  try { navigator.sendBeacon("/api/provresa", new Blob([JSON.stringify({ ...body, token })], { type: "application/json" })); } catch { /* One page less in the list. */ }
}
