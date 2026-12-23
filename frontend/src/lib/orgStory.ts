import { htmlToText } from "@/lib/htmlToText";

const INTRO_MAX = 180;
// A story pasted as one long block is broken into readable pieces.
const LONG_PARAGRAPH = 600;
const SENTENCES = 3;

// An organisation's description as the line at the top of its page and the
// story further down. A short opening paragraph (or sentence) is the line; it
// isn't repeated when it is a paragraph of its own.
export function splitOrgStory(description: string | null): { intro: string | null; story: string[] } {
  const paragraphs = htmlToText(description ?? "").split("\n").filter(Boolean);
  if (!paragraphs.length) return { intro: null, story: [] };
  const [first, ...rest] = paragraphs;
  if (first.length <= INTRO_MAX) return { intro: first, story: rest.flatMap(breakUp) };
  const sentence = sentences(first)[0];
  return { intro: sentence.length <= INTRO_MAX ? sentence : null, story: paragraphs.flatMap(breakUp) };
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
}

function breakUp(paragraph: string): string[] {
  if (paragraph.length <= LONG_PARAGRAPH) return [paragraph];
  const all = sentences(paragraph);
  return Array.from({ length: Math.ceil(all.length / SENTENCES) }, (_, i) => all.slice(i * SENTENCES, (i + 1) * SENTENCES).join(" "));
}
