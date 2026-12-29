// Web addresses in plain text (a project update): the text cut into parts,
// where a part with `href` is an address. Only http and https, so nothing a
// person writes can become a script link.

export type TextPart = { text: string; href?: string };

const ADDRESS = /https?:\/\/[^\s<>"”]+/gi;

export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(ADDRESS)) {
    // Punctuation after an address belongs to the sentence, and so does a
    // closing bracket that wasn't opened inside the address.
    let url = m[0].replace(/[.,;:!?'’…]+$/, "");
    while (url.endsWith(")") && url.split(")").length > url.split("(").length) url = url.slice(0, -1).replace(/[.,;:!?'’…]+$/, "");
    if (!URL.canParse(url)) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: url, href: url });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
