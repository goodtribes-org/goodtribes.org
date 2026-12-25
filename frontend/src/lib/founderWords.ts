import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { GUIDE_AREAS, type GuideArea } from "@/lib/dreamGuide";

// The founder's own words from Drömguiden — the dream ("Vad vill du
// förändra?") and why they do it ("Vad driver dig…") — for the project page
// (#275): the polaroid without an image and "Varför jag gör det här". Their
// words, not the AI's summary, give a project its voice.
//
// Drömguiden keeps no separate copy of the answers: with AI they are the
// messages of the project's AI_INTAKE room (question from the AI, answer from
// the founder), without AI they are the description's <h3> sections. Both
// are read here, in either language the guide ran in.

export type FounderWords = { dream: string | null; why: string | null };

type Labels = { dream: string[]; why: string[]; unknown: string[] };

const text = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// With AI: the founder's message right after the AI asked the question.
function answersInMessages<K extends string>(messages: { body: string; isAi: boolean }[], questions: Record<K, string[]>, unknown: string[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (let i = 0; i < messages.length - 1; i++) {
    const m = messages[i];
    const next = messages[i + 1];
    if (!m.isAi || next.isAi) continue;
    const q = text(m.body);
    const answer = text(next.body);
    if (!answer || unknown.some((u) => same(u, answer))) continue;
    for (const key of Object.keys(questions) as K[]) if (!out[key] && questions[key].some((l) => same(l, q))) out[key] = answer;
  }
  return out;
}

export function founderWordsFromMessages(messages: { body: string; isAi: boolean }[], labels: Labels): FounderWords {
  const { dream, why } = answersInMessages(messages, { dream: labels.dream, why: labels.why }, labels.unknown);
  return { dream: dream ?? null, why: why ?? null };
}

// Without AI: the text under the "Drömmen" / "Varför du" headings, up to the
// next heading. A follow-up answer sits in the same section; only the first
// paragraph is the answer itself.
function answersInDescription<K extends string>(html: string, headings: Record<K, string[]>): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const s of html.split(/<h3[^>]*>/i).slice(1)) {
    const [heading, rest = ""] = s.split(/<\/h3>/i);
    const answer = text(rest.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? rest);
    if (!answer) continue;
    const h = text(heading);
    for (const key of Object.keys(headings) as K[]) if (!out[key] && headings[key].some((l) => same(l, h))) out[key] = answer;
  }
  return out;
}

export function founderWordsFromDescription(html: string, labels: { dream: string[]; why: string[] }): FounderWords {
  const { dream, why } = answersInDescription(html, { dream: labels.dream, why: labels.why });
  return { dream: dream ?? null, why: why ?? null };
}

// What Drömguiden heard. A project that never answered it may have told its
// dream since (#968): that is the page's dream too, with `dreamBy` saying who
// wrote it. Why they do it is then a part of the story of its own, under the
// name of whoever told it, never the founder's by default.
export async function getFounderWords(projectId: string, description: string | null): Promise<FounderWords & { dreamBy: string | null }> {
  const words = await guideWords(projectId, description);
  if (words.dream) return { ...words, dreamBy: null };
  const told = await prisma.projectStoryPart.findFirst({
    where: { projectId, kind: "DREAM", approvedAt: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { text: true, author: { select: { name: true } } },
  });
  return { ...words, dream: told?.text ?? null, dreamBy: told?.author.name?.trim() || null };
}

async function guideWords(projectId: string, description: string | null): Promise<FounderWords> {
  const { dream, why_you } = await getGuideAnswers(projectId, description);
  return { dream: dream ?? null, why: why_you ?? null };
}

/** Each question the founder answered in Drömguiden, in their own words (#984). "Vet inte än" is no answer. */
export async function getGuideAnswers(projectId: string, description: string | null): Promise<Partial<Record<GuideArea, string>>> {
  const [sv, en, dream] = await Promise.all([
    getTranslations({ locale: "sv", namespace: "DreamGuide" }),
    getTranslations({ locale: "en", namespace: "DreamGuide" }),
    prisma.dreamConversation.findUnique({ where: { projectId }, select: { roomId: true } }),
  ]);
  const labels = (what: "title" | "area") =>
    Object.fromEntries(GUIDE_AREAS.map((a) => [a, [sv(`questions.${a}.${what}`), en(`questions.${a}.${what}`)]])) as Record<GuideArea, string[]>;
  if (dream) {
    const messages = await prisma.message.findMany({
      where: { roomId: dream.roomId },
      orderBy: { createdAt: "asc" },
      select: { body: true, isAi: true },
      take: 40,
    });
    const told = answersInMessages(messages, labels("title"), [sv("unknownAnswer"), en("unknownAnswer")]);
    if (Object.keys(told).length > 0) return told;
  }
  return description?.includes("<h3") ? answersInDescription(description, labels("area")) : {};
}
