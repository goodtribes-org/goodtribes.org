import { prisma } from "@/lib/prisma";
import { getStewardUser } from "@/lib/aiAgents";
import { isSiteAdmin } from "@/lib/authz";
import { type BorrowIdea, lang } from "@/lib/borrowIdeas";
import { borrowPageOpen, isCleared } from "@/lib/borrowOpen";
import { createProjectRecord } from "@/lib/createProject";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { escapeHtml } from "@/lib/renderBody";

/** What this person may see: the open ideas, and for a site admin all of them. */
export async function borrowAccess(userId: string | null | undefined) {
  const admin = !!userId && (await isSiteAdmin(userId));
  return { open: borrowPageOpen() || admin, sees: (id: string) => admin || isCleared(id) };
}

const WORDS = {
  sv: { titleIn: "i", wiki: "Idén vi lånade", wikiSlug: "iden-vi-lanade", basis: "Bygger på", own: "Så vill vi göra", thought: "Tanken att låna", keep: "Behåll det här", change: "Gör det till ert", good: "Bra att veta", ask: "Innan ni börjar", stop: "När stannar vi?", from: "Härifrån kommer den", sources: "Så vet vi det här" },
  en: { titleIn: "in", wiki: "The idea we borrowed", wikiSlug: "the-idea-we-borrowed", basis: "Builds on", own: "How we want to do it", thought: "The thought to borrow", keep: "Keep this", change: "Make it yours", good: "Good to know", ask: "Before you begin", stop: "When do we stop?", from: "Where it comes from", sources: "How we know this" },
};

/** "Repair Café, Amsterdam, Nederländerna": where the idea comes from, in one line. */
export function originOf(x: BorrowIdea, locale: string): string {
  const l = lang(locale);
  return x.level === "idea" ? x.title[l] : `${x.org ?? x.title[l]}, ${x.place[l]}`;
}

export function borrowWiki(x: BorrowIdea, locale: string, change?: string): string {
  const l = lang(locale);
  const w = WORDS[l];
  const p = (s: string) => `<p>${escapeHtml(s)}</p>`;
  const part = (heading: string, text?: string) => (text ? `<h2>${escapeHtml(heading)}</h2>${p(text)}` : "");
  return [
    `<p><strong>${escapeHtml([originOf(x, l), x.when?.[l]].filter(Boolean).join(", "))}.</strong> ${escapeHtml(x.what[l])}</p>`,
    ...(x.how?.[l] ?? []).map(p),
    p([x.figure?.[l], x.figureText[l].replace(/\.$/, "")].filter(Boolean).join(" ") + "."),
    part(w.own, change),
    part(w.thought, x.thought?.[l]),
    part(w.keep, x.keep?.[l]),
    part(w.change, x.change?.[l]),
    `<h2>${escapeHtml(w.good)}</h2><ul>${x.good[l].map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`,
    part(w.ask, x.careful?.[l]),
    part(w.stop, x.stop?.[l]),
    part(w.from, x.from[l]),
    x.sources.length ? `<h2>${escapeHtml(w.sources)}</h2><ul>${x.sources.map((s) => `<li><a href="${escapeHtml(s.url)}">${escapeHtml(s.label[l])}</a></li>`).join("")}</ul>` : "",
  ].join("");
}

/** The same thing somewhere else, or something of one's own that builds on it. */
export type Start = { way: "same"; place: string } | { way: "own"; name: string; change: string };

// A private project of one's own, made the ordinary way (the draft limit
// included), with the idea's small tasks instead of the usual step cards and a
// wiki page on where the idea comes from. Nothing is published, no AI. The
// cards are GoodTribes', like the step cards, so the creator's bonus is too.
export async function startFromIdea(x: BorrowIdea, p: { ownerId: string; locale: string; start: Start }) {
  const l = lang(p.locale);
  const w = WORDS[l];
  const own = p.start.way === "own" ? p.start : null;
  const what = own ? own.change : x.what[l];
  const project = await createProjectRecord({
    title: p.start.way === "same" ? `${x.title[l]} ${w.titleIn} ${p.start.place}` : p.start.name,
    summary: what,
    description: `<p>${escapeHtml(what)}</p><p>${w.basis} ${escapeHtml(originOf(x, l))}.</p>`,
    sdgGoals: x.goals,
    ownerId: p.ownerId,
    contentLocale: l,
    ideaStepCards: false,
  });
  const steward = await getStewardUser();
  await prisma.$transaction([
    prisma.kanbanCard.createMany({
      data: x.tasks.map((t, i) => ({
        projectSlug: project.slug, title: t.title[l], description: t.how ? `<p>${escapeHtml(t.how[l])}</p>` : null,
        column: "TODO", order: i, category: CATEGORY_ORDER[0], phase: "IDEA" as const, firstTaskTime: t.time, createdById: steward.id,
      })),
    }),
    prisma.wikiPage.create({ data: { projectSlug: project.slug, slug: w.wikiSlug, title: w.wiki, content: borrowWiki(x, l, own?.change), createdById: p.ownerId } }),
  ]);
  return project;
}
