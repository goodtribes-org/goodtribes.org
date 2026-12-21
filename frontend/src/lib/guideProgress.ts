// Drömguidens svar medan man svarar (deltagartestets uppgift 2, 2026-12-21):
// "sluta halvvägs och hitta tillbaka till det du skrev" gick inte, eftersom
// guiden inte sparade något förrän man skapade projektet. Nu sparas det man
// skrivit för den här personen: inloggad i webbläsaren under nyckeln med
// personens id (finns kvar i en ny flik, syns aldrig för någon annan som
// loggar in på samma dator), utloggad bara i fliken. Aldrig i adressen.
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

/** Clears the saved answers only when they are this dream's (another tab's dream stays). */
export function clearGuideProgressFor(userId: string | null, dream: string) {
  const { key, storage } = store(userId);
  try {
    const raw = storage().getItem(key);
    if (!raw) return;
    const saved = ((JSON.parse(raw) as { answers?: { dream?: string } }).answers?.dream ?? "").trim();
    if (!saved || saved === dream.trim()) storage().removeItem(key);
  } catch {}
}
