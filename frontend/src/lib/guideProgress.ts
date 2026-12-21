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

/** The answers as one comparable string: trimmed, empty ones left out, keys in order. */
function answersKey(answers: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(answers)
      .sort()
      .map((k) => [k, typeof answers[k] === "string" ? (answers[k] as string).trim() : answers[k]])
      .filter(([, v]) => v !== "" && v !== undefined && v !== null),
  );
}

/**
 * Clears the saved answers only when they are exactly the version that was
 * made: another dream, or a newer version of the same one in another tab,
 * stays (Codex, 0ffcf116 and a2c0dabb8).
 */
export function clearGuideProgressFor(userId: string | null, answers: Record<string, unknown>) {
  const { key, storage } = store(userId);
  try {
    const raw = storage().getItem(key);
    if (!raw) return;
    const saved = (JSON.parse(raw) as { answers?: Record<string, unknown> }).answers ?? {};
    if (answersKey(saved) === answersKey(answers)) storage().removeItem(key);
  } catch {}
}
