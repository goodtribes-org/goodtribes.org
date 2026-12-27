// Where the founder's words go in the project's story: after its opening, so
// the text starts by itself and the words stand out in the middle of it. The
// description is HTML or markdown, written by the project; it is only ever cut
// between two sections, never changed.

const words = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[#*_>]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

const VOID = /^(br|hr|img|input|wbr|col|source)$/i;
// Cut inside a list or a wrapper and both halves would be broken HTML.
function balanced(html: string): boolean {
  let open = 0;
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9]*)[^>]*?(\/?)>/gi)) {
    if (VOID.test(m[2]) || m[3]) continue;
    open += m[1] ? -1 : 1;
    if (open < 0) return false;
  }
  return open === 0;
}

export function storyParts(text: string, quote: string | null): { before: string; after: string } {
  if (!quote) return { before: text, after: "" };
  const html = text.trimStart().startsWith("<");
  const heading = html ? /<h[1-4][\s>]/gi : /^#{1,4} /gm;
  const starts = [...text.matchAll(heading)].map((m) => m.index);
  // The first heading that has something before it.
  let cut = starts.find((i) => words(text.slice(0, i)) !== "") ?? -1;
  if (cut < 0) {
    const first = html ? text.search(/<\/p>/i) : text.trimEnd().indexOf("\n\n");
    if (first >= 0) cut = first + (html ? 4 : 2);
  }
  if (cut < 0 || (html && !balanced(text.slice(0, cut)))) return { before: "", after: text };
  const before = text.slice(0, cut);
  // The dream from Drömguiden is often that whole first section already.
  const body = html ? before.replace(/<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>/gi, "") : before.replace(/^#{1,4} .*$/gm, "");
  return words(body) === words(quote) ? { before: "", after: text.slice(cut) } : { before, after: text.slice(cut) };
}

// Whether the story already holds these very words, so they aren't said twice.
export function storySays(text: string | null, quote: string): boolean {
  return words(text ?? "").includes(words(quote));
}

const bare = (s: string) => words(s).replace(/[.!?…"”“\s]+$/, "").replace(/^["”“\s]+/, "");
export const sameWords = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && bare(a) === bare(b);

/** The story without its first paragraph when the project's card already says
 *  those very words. A story that is only that paragraph is left alone. */
export function withoutOpening(text: string, said: string | null): string {
  if (!said) return text;
  const html = text.trimStart().startsWith("<");
  const first = html ? /^\s*<p[^>]*>[\s\S]*?<\/p>/i.exec(text)?.[0] : /^\s*[^\n]+(?:\n(?!\s*\n)[^\n]+)*(?=\n\s*\n)/.exec(text)?.[0];
  if (!first || !sameWords(first, said)) return text;
  const rest = text.slice(first.length);
  return words(rest) ? rest.trimStart() : text;
}
