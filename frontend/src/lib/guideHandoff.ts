// Drömguidens svar på väg mellan sidor (gt:dream-guide, never the URL).
// sessionStorage belongs to one tab, so two tabs never take each other's
// dream (Codex, 33251781 and 60b5a475). localStorage is the fallback for a
// login link that opens in a new tab when the server copy couldn't be made.
// Both copies carry the same handoff id, so a tab only clears its own.
export const GUIDE_KEY = "gt:dream-guide";

export type GuideHandoff = Record<string, unknown> & { handoff?: string; at?: number };

/** Saves the answers for the next page in this tab. False when nothing could be saved. */
export function saveGuideHandoff(data: Record<string, unknown>): boolean {
  const json = JSON.stringify({ ...data, handoff: `${Date.now()}-${Math.random().toString(36).slice(2)}`, at: Date.now() });
  let saved = false;
  for (const store of [() => sessionStorage, () => localStorage]) {
    try {
      store().setItem(GUIDE_KEY, json);
      saved = true;
    } catch {}
  }
  return saved;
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

/** This tab's answers, without taking them (the login page's quote). */
export function peekGuideHandoff(): GuideHandoff | null {
  return read(() => sessionStorage) ?? read(() => localStorage);
}

/**
 * Takes the answers for the guide: this tab's copy first, and the shared
 * copy only when this tab has none. Another tab's shared copy is left alone.
 */
export function takeGuideHandoff(): { own: GuideHandoff | null; shared: GuideHandoff | null } {
  const own = read(() => sessionStorage);
  drop(() => sessionStorage);
  const local = read(() => localStorage);
  if (own) {
    if (local && local.handoff === own.handoff) drop(() => localStorage);
    return { own, shared: null };
  }
  return { own: null, shared: local };
}

/** Clears the shared copy once the guide has used it. */
export function dropSharedGuideHandoff() {
  drop(() => localStorage);
}
