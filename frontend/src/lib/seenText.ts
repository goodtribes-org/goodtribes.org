// A box saved from a page someone else may have changed since: the text the
// person had in front of them is sent along, so a colleague's newer words are
// shown before they are replaced. A form sends line breaks as CRLF.
const plain = (s: string | null | undefined) => (s ?? "").replace(/\r\n?/g, "\n").trim();
export const sameText = (a: string | null | undefined, b: string | null | undefined) => plain(a) === plain(b);

/** What to show instead of saving, or null when the box says what the person saw (or already what they wrote). */
export function newerText(seen: FormDataEntryValue | null, now: string | null | undefined, mine: string | null): { newer: string } | null {
  if (typeof seen !== "string" || sameText(seen, now) || sameText(mine, now)) return null;
  return { newer: now ?? "" };
}
