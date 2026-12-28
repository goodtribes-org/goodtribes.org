// Evidence URLs are free-text user input rendered as an anchor. Anything that
// isn't plain http(s) — `javascript:`, `data:`, a relative path that would
// resolve against goodtribes.org — is dropped rather than linked.
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
