// Drömguidens svar medan man svarar (deltagartestets uppgift 2, 2026-12-21):
// "sluta halvvägs och hitta tillbaka till det du skrev" gick inte, eftersom
// guiden inte sparade något förrän man skapade projektet. Nu sparas det man
// skrivit för den här personen: inloggad i webbläsaren under nyckeln med
// personens id (finns kvar i en ny flik, syns aldrig för någon annan som
// loggar in på samma dator), utloggad bara i fliken. Aldrig i adressen.
export const GUIDE_KEEP_MS = 24 * 60 * 60 * 1000;
const PREFIX = "gt:dream-guide-progress";

export type GuideProgress = Record<string, unknown> & { step: number; at: number };

function store(userId: string | null): { key: string; storage: () => Storage } {
  return userId ? { key: `${PREFIX}:${userId}`, storage: () => localStorage } : { key: PREFIX, storage: () => sessionStorage };
}

/** False when the browser wouldn't keep it (then the guide says so). */
export function saveGuideProgress(userId: string | null, data: Record<string, unknown>, step: number): boolean {
  const { key, storage } = store(userId);
  try {
    storage().setItem(key, JSON.stringify({ ...data, step, at: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function readGuideProgress(userId: string | null, maxAgeMs: number): GuideProgress | null {
  const { key, storage } = store(userId);
  try {
    const raw = storage().getItem(key);
    if (!raw) return null;
    const g = JSON.parse(raw) as GuideProgress;
    return Date.now() - (g.at ?? 0) < maxAgeMs ? g : null;
  } catch {
    return null;
  }
}

export function clearGuideProgress(userId: string | null) {
  const { key, storage } = store(userId);
  try {
    storage().removeItem(key);
  } catch {}
}

// What is compared to tell two versions apart: everything the person
// writes or chooses, not when or where it was saved, or the conversation it
// came out of (that stays in this browser and never follows to the server).
const IGNORED = new Set(["step", "at", "stashId", "msgs", "typed", "phase"]);

function normalize(v: unknown): unknown {
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === "object") {
    return Object.keys(v as Record<string, unknown>)
      .sort()
      .map((k) => [k, normalize((v as Record<string, unknown>)[k])])
      .filter(([, x]) => x !== "" && x !== undefined && x !== null);
  }
  return v;
}

function versionKey(data: Record<string, unknown>): string {
  const kept = Object.fromEntries(Object.entries(data).filter(([k]) => !IGNORED.has(k)));
  return JSON.stringify(normalize(kept));
}

/**
 * Clears the saved guide only when it is exactly the version that was made:
 * another dream, or a newer version of the same one in another tab (a later
 * answer, a new name, another choice), stays (Codex, 0ffcf116, a2c0dabb8 and
 * 1b3772c57).
 */
export function clearGuideProgressFor(userId: string | null, made: Record<string, unknown>) {
  const { key, storage } = store(userId);
  try {
    const raw = storage().getItem(key);
    if (!raw) return;
    if (versionKey(JSON.parse(raw) as Record<string, unknown>) === versionKey(made)) storage().removeItem(key);
  } catch {}
}
