import { prisma } from "@/lib/prisma";
import { getStewardUser } from "@/lib/aiAgents";
import { isSiteAdmin } from "@/lib/authz";
import { createProjectRecord } from "@/lib/createProject";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { isCleared, provenPageOpen } from "@/lib/provenOpen";
import { type ProvenExample, lang } from "@/lib/provenExamples";
import { escapeHtml } from "@/lib/renderBody";

/** What this person may see: cleared examples, and for a site admin all of them. */
export async function provenAccess(userId: string | null | undefined) {
  const admin = !!userId && (await isSiteAdmin(userId));
  return { open: provenPageOpen() || admin, sees: (id: string) => admin || isCleared(id) };
}

const WORDS = {
  sv: { titleIn: "i", wiki: "Så gjorde de", keep: "Behåll det här", change: "Gör det till ert", hard: "Det svåra", ask: "Fråga först", stop: "När stannar vi?", first: "Tack till dem som var först", sources: "Så vet vi det här", basis: "Vi utgår från något som redan fungerar" },
  en: { titleIn: "in", wiki: "How they did it", keep: "Keep this", change: "Make it yours", hard: "The hard parts", ask: "Ask first", stop: "When do we stop?", first: "Thanks to those who went first", sources: "How we know this", basis: "We build on something that already works" },
};

export function exampleWiki(x: ProvenExample, locale: string): string {
  const l = lang(locale);
  const w = WORDS[l];
  const p = (s: string) => `<p>${escapeHtml(s)}</p>`;
  const h = (s: string) => `<h2>${escapeHtml(s)}</h2>`;
  return [
    `<p><strong>${escapeHtml(x.place[l])}, ${x.when[l]}.</strong> ${escapeHtml(x.what[l])}</p>`,
    ...x.how[l].map(p),
    p(`${x.figure[l]} ${x.figureText[l]}.`),
    h(w.keep), p(x.keep[l]),
    h(w.change), p(x.change[l]),
    h(w.hard), `<ul>${x.hard[l].map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`,
    h(w.ask), p(x.ask[l]),
    h(w.stop), p(x.stop[l]),
    h(w.first), p(x.first[l]),
    h(w.sources), `<ul>${x.sources.map((s) => `<li><a href="${escapeHtml(s.url)}">${escapeHtml(s.label[l])}</a></li>`).join("")}</ul>`,
  ].join("");
}

// A private project of one's own, made the ordinary way (the draft limit
// included), with the example's five tasks instead of the usual step cards
// and a wiki page on how the first ones did it. Nothing is published, no AI.
// The cards are GoodTribes', like the step cards, so the creator's bonus is too.
export async function startFromExample(x: ProvenExample, p: { ownerId: string; place: string; locale: string }) {
  const l = lang(p.locale);
  const w = WORDS[l];
  const project = await createProjectRecord({
    title: `${x.title[l]} ${w.titleIn} ${p.place}`,
    summary: x.what[l],
    description: `<p>${escapeHtml(x.what[l])}</p><p>${w.basis}: ${escapeHtml(x.place[l])}, ${x.when[l]}.</p>`,
    sdgGoals: x.goals,
    ownerId: p.ownerId,
    contentLocale: l,
    ideaStepCards: false,
  });
  const steward = await getStewardUser();
  await prisma.$transaction([
    prisma.kanbanCard.createMany({
      data: x.tasks.map((t, i) => ({
        projectSlug: project.slug, title: t.title[l], description: `<p>${escapeHtml(t.how[l])}</p>`,
        column: "TODO", order: i, category: CATEGORY_ORDER[0], phase: "IDEA" as const, firstTaskTime: t.time, createdById: steward.id,
      })),
    }),
    prisma.wikiPage.create({ data: { projectSlug: project.slug, slug: l === "en" ? "how-they-did-it" : "sa-gjorde-de", title: w.wiki, content: exampleWiki(x, l), createdById: p.ownerId } }),
  ]);
  return project;
}
