import { escapeHtml, htmlToPreviewText, plainTextToHtml } from "@/lib/renderBody";

// The forum's rules (#970), without the database so client components can use
// them. A topic is a top-level message in a project's or organisation's
// channel; the answers are its thread.

export const TITLE_MAX = 90;
export const TOPICS_PER_PAGE = 30;

// The channels every project starts with (lib/createProject.ts) have a label
// in Messages.area; one a team has made itself shows its own name.
const KNOWN_AREAS: Record<string, "general" | "ideas" | "decisions"> = { "allmänt": "general", allmant: "general", ideer: "ideas", "idéer": "ideas", beslut: "decisions" };

export function areaKey(name: string | null): "general" | "ideas" | "decisions" | null {
  return KNOWN_AREAS[(name ?? "").toLowerCase()] ?? null;
}

export function areaName(name: string | null): string {
  const text = (name ?? "").replace(/-/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

export function cleanTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim().slice(0, TITLE_MAX).trim();
}

const plain = (body: string) => htmlToPreviewText(body.replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, "$& ")).replace(/\s+/g, " ").trim();

/** What a topic is called in the list, and the line under it. A post without a heading is called by its first words. */
export function topicLines(topic: { title?: string | null; body: string }): { heading: string; rest: string } {
  const text = plain(topic.body);
  if (topic.title) return { heading: topic.title, rest: text };
  if (text.length <= TITLE_MAX) return { heading: text, rest: "" };
  const end = /[.!?](?=\s)/.exec(text);
  if (end && end.index < TITLE_MAX) return { heading: text.slice(0, end.index + 1), rest: text.slice(end.index + 1).trim() };
  const cut = text.lastIndexOf(" ", TITLE_MAX - 1);
  return { heading: `${text.slice(0, cut > 40 ? cut : TITLE_MAX - 1)}…`, rest: text };
}

/** The whole post as one text, for places that show messages without headings (the feed, search, the review queue). */
export function withTitle(message: { title?: string | null; body: string }): string {
  if (!message.title) return message.body;
  const body = message.body.trimStart().startsWith("<") || !message.body.trim() ? message.body : plainTextToHtml(message.body);
  return `<p><strong>${escapeHtml(message.title)}</strong></p>${body}`;
}

/** New since you last read here: someone else wrote last, after both your last visit and the time you opened the topic. */
export function isNewTopic(topic: { lastAt: string; lastById: string }, readAt: string | undefined, openedAt: string | undefined, me: string | null): boolean {
  if (!me || topic.lastById === me) return false;
  return (!readAt || topic.lastAt > readAt) && (!openedAt || topic.lastAt > openedAt);
}

/** Log in, and come back to the project's forum with the writing field open (#1073). */
export const loginToWrite = (slug: string) => `/login?callbackUrl=${encodeURIComponent(`/projects/${slug}/samtal?nytt=1`)}`;
