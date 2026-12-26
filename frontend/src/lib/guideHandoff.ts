// Drömguidens svar på väg mellan sidor (gt:dream-guide, never the URL).
// sessionStorage belongs to one tab, so two tabs never take each other's
// dream (Codex, 33251781 and 60b5a475). localStorage is the fallback for a
// login link that opens in a new tab when the server copy couldn't be made.
// Both copies carry the same handoff id, so a tab only clears its own, and
// the shared copy is only used by the page whose address names that id
// (?h=<id>: an id, never the text), so a stale or another tab's dream never
// comes back on its own (Codex, b3c1f4b4).
export const HANDOFF_PARAM = "h";
export const GUIDE_KEY = "gt:dream-guide";

export type GuideHandoff = Record<string, unknown> & { handoff?: string; at?: number };

/** Saves the answers for the next page; its id goes in that page's address. Null when nothing could be saved. */
export function saveGuideHandoff(data: Record<string, unknown>): string | null {
  const handoff = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const json = JSON.stringify({ ...data, handoff, at: Date.now() });
  let saved = false;
  for (const store of [() => sessionStorage, () => localStorage]) {
    try {
      store().setItem(GUIDE_KEY, json);
      saved = true;
    } catch {}
  }
  return saved ? handoff : null;
}

/** The id in this page's address, if the shared copy may be used here. */
export function handoffFromUrl(url: string = typeof window === "undefined" ? "" : window.location.href): string | null {
  try {
    const u = new URL(url, "http://x");
    const direct = u.searchParams.get(HANDOFF_PARAM);
    if (direct) return direct;
    // The login page: the id rides in the address it returns to.
    const back = u.searchParams.get("callbackUrl");
    return back ? new URL(back, "http://x").searchParams.get(HANDOFF_PARAM) : null;
  } catch {
    return null;
  }
}

function read(store: () => Storage): GuideHandoff | null {
  try {
    const raw = store().getItem(GUIDE_KEY);
    return raw ? (JSON.parse(raw) as GuideHandoff) : null;
  } catch {
    return null;
  }
}

function drop(store: () => Storage) {
  try {
    store().removeItem(GUIDE_KEY);
  } catch {}
}

const matches = (g: GuideHandoff | null, id: string | null) => (g && id && g.handoff === id ? g : null);

/** The answers for this page, without taking them (the login page's quote). */
export function peekGuideHandoff(id: string | null = handoffFromUrl()): GuideHandoff | null {
  // Only the copy the address names (Codex, afc00e78): a copy left in the
  // tab by someone else never comes back without its id.
  return matches(read(() => sessionStorage), id) ?? matches(read(() => localStorage), id);
}

/**
 * Takes the answers for the guide: the copy the address names, from this
 * tab or the shared store. Without an id in the address, none (Codex,
 * afc00e78: a handover left in the tab by someone else came back for the
 * next person). Another tab's shared copy is left alone.
 */
export function takeGuideHandoff(id: string | null = handoffFromUrl()): { own: GuideHandoff | null; shared: GuideHandoff | null } {
  const session = read(() => sessionStorage);
  const local = read(() => localStorage);
  const own = matches(session, id);
  if (own) {
    drop(() => sessionStorage);
    if (local && local.handoff === own.handoff) drop(() => localStorage);
    return { own, shared: null };
  }
  return { own: null, shared: matches(local, id) };
}

/**
 * The guide has settled which answers count, so the address stops naming the
 * ones it came with: a reload or Back then finds what was written since.
 */
export function forgetHandoffInUrl(...params: string[]) {
  const u = new URL(window.location.href);
  for (const p of [HANDOFF_PARAM, ...params]) u.searchParams.delete(p);
  if (u.href !== window.location.href) window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
}

/** Clears the shared copy once the guide has used it. */
export function dropSharedGuideHandoff() {
  drop(() => localStorage);
}

/** Puts this tab's copy back while the guide waits for a choice, so a reload still has it. */
export function keepGuideHandoff(g: GuideHandoff) {
  try {
    sessionStorage.setItem(GUIDE_KEY, JSON.stringify(g));
  } catch {}
}

/** Clears this tab's copy once the guide is done with it. */
export function dropOwnGuideHandoff() {
  drop(() => sessionStorage);
}
