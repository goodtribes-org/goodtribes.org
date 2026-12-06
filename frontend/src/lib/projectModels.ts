import { prisma } from "@/lib/prisma";
import { PROJECT_PHASES } from "@/lib/projectPhase";

// Förebild (#481, förslag 10): a published project whose leads switched on
// "Får användas som förebild" can be the starting point of a new project.
//
// What comes along is the shape of the work, never its contents: the cards'
// titles and subtasks per phase and step (into the new project's wishlist)
// and the wiki's page structure (titles and order, empty pages). Texts,
// members, tokens and decisions stay where they are. The new project shows
// "Startade från …", the model's lessons and a link to its impact model —
// read from the model, not copied. Credited by name only (Niklas,
// 2026-12-06): no tokens, no shares, nothing like a fork's commitments.

export const MAX_MODEL_CARDS = 60;
export const MAX_MODEL_WIKI_PAGES = 40;

export type ModelCard = {
  title: string;
  phase: string | null;
  stepKey: string | null;
  category: string | null;
  order: number;
  subtasks: { title: string }[];
};

export type ModelWikiPage = { id: string; slug: string; title: string; order: number; parentId: string | null };

export function isUsableModel(p: { publishedAt: Date | null; hiddenAt: Date | null; modelAllowedAt: Date | null } | null): boolean {
  return !!p && !!p.publishedAt && !p.hiddenAt && !!p.modelAllowedAt;
}

export const USABLE_MODEL_WHERE = { publishedAt: { not: null }, hiddenAt: null, modelAllowedAt: { not: null } } as const;

const phaseRank = (phase: string | null) => {
  const i = PROJECT_PHASES.findIndex((p) => p.value === phase);
  return i === -1 ? PROJECT_PHASES.length : i;
};
const cardKey = (c: { title: string; phase: string | null; stepKey: string | null }) =>
  `${c.phase ?? ""}|${c.stepKey ?? ""}|${c.title.trim().toLowerCase()}`;

// The model's cards to copy, in journey order (phase, then the board's own
// order). A card the new project already has — the Idé step cards every
// project gets — isn't copied twice. Capped, so a big board doesn't flood a
// new project's wishlist.
export function planModelCards(model: ModelCard[], existing: { title: string; phase: string | null; stepKey: string | null }[]): ModelCard[] {
  const seen = new Set(existing.map(cardKey));
  const out: ModelCard[] = [];
  for (const c of [...model].sort((a, b) => phaseRank(a.phase) - phaseRank(b.phase) || a.order - b.order)) {
    const title = c.title.trim();
    if (!title) continue;
    const key = cardKey(c);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...c, title, subtasks: c.subtasks.map((s) => ({ title: s.title.trim() })).filter((s) => s.title) });
    if (out.length >= MAX_MODEL_CARDS) break;
  }
  return out;
}

// The wiki pages in an order where a parent always comes before its
// children, so each new page can point at its parent's new id. A page whose
// parent isn't copied becomes a top-level page.
export function planModelWiki(pages: ModelWikiPage[]): ModelWikiPage[] {
  const byParent = new Map<string | null, ModelWikiPage[]>();
  const ids = new Set(pages.map((p) => p.id));
  for (const p of pages) {
    const parent = p.parentId && ids.has(p.parentId) ? p.parentId : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), { ...p, parentId: parent }]);
  }
  const out: ModelWikiPage[] = [];
  const walk = (parent: string | null) => {
    for (const p of (byParent.get(parent) ?? []).sort((a, b) => a.order - b.order)) {
      if (out.length >= MAX_MODEL_WIKI_PAGES) return;
      out.push(p);
      walk(p.id);
    }
  };
  walk(null);
  return out;
}

// Projects a new one can start from, newest permission first.
export async function listProjectModels(limit = 24) {
  return prisma.project.findMany({
    where: USABLE_MODEL_WHERE,
    orderBy: { modelAllowedAt: "desc" },
    take: limit,
    select: { slug: true, title: true, slogan: true, phase: true },
  });
}

export async function usableModelBySlug(slug: string | null | undefined) {
  if (!slug) return null;
  const p = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, slogan: true, phase: true, publishedAt: true, hiddenAt: true, modelAllowedAt: true },
  });
  return isUsableModel(p) ? p : null;
}

// Copies the model's shape into a just-created project and links the two.
// Best-effort around the project: if the model is gone or no longer allowed,
// the new project simply starts empty, as it would have anyway.
export async function applyProjectModel(params: { projectId: string; projectSlug: string; ownerId: string; modelSlug: string | null | undefined }) {
  const model = await usableModelBySlug(params.modelSlug);
  if (!model || model.slug === params.projectSlug) return null;

  const [modelCards, existing, modelPages] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { projectSlug: model.slug, source: { not: "github" } },
      select: { title: true, phase: true, stepKey: true, category: true, order: true, subtasks: { select: { title: true }, orderBy: { order: "asc" } } },
    }),
    prisma.kanbanCard.findMany({ where: { projectSlug: params.projectSlug }, select: { title: true, phase: true, stepKey: true } }),
    prisma.wikiPage.findMany({ where: { projectSlug: model.slug, hiddenAt: null }, select: { id: true, slug: true, title: true, order: true, parentId: true } }),
  ]);
  const cards = planModelCards(modelCards, existing);
  const pages = planModelWiki(modelPages);
  const firstOrder = (await prisma.kanbanCard.aggregate({ where: { projectSlug: params.projectSlug, column: "BACKLOG" }, _max: { order: true } }))._max.order ?? -1;

  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: params.projectId }, data: { startedFromProjectId: model.id } });
    for (const [i, c] of cards.entries()) {
      await tx.kanbanCard.create({
        data: {
          projectSlug: params.projectSlug,
          title: c.title,
          column: "BACKLOG",
          order: firstOrder + 1 + i,
          phase: c.phase === "SPRINT" ? "IDEA" : (c.phase as never),
          stepKey: c.stepKey,
          category: c.category,
          createdById: params.ownerId,
          ...(c.subtasks.length ? { subtasks: { create: c.subtasks.map((s, j) => ({ title: s.title, order: j })) } } : {}),
        },
      });
    }
    const newIds = new Map<string, string>();
    const taken = new Set((await tx.wikiPage.findMany({ where: { projectSlug: params.projectSlug }, select: { slug: true } })).map((p) => p.slug));
    for (const p of pages) {
      let slug = p.slug;
      for (let n = 2; taken.has(slug); n++) slug = `${p.slug}-${n}`;
      taken.add(slug);
      const created = await tx.wikiPage.create({
        data: {
          projectSlug: params.projectSlug,
          slug,
          title: p.title,
          content: "",
          order: p.order,
          parentId: p.parentId ? (newIds.get(p.parentId) ?? null) : null,
          createdById: params.ownerId,
        },
        select: { id: true },
      });
      newIds.set(p.id, created.id);
    }
  });
  return { model, cards: cards.length, wikiPages: pages.length };
}

// What the new project shows about where it started: the model's name and
// its lessons, read live from the model (never copied). Members' own lessons
// (PRD 4i) and what the team learned from its tests.
export async function loadStartedFrom(projectId: string) {
  const p = await prisma.project.findUnique({
    where: { id: projectId },
    select: { startedFromProject: { select: { id: true, slug: true, title: true, publishedAt: true, hiddenAt: true } } },
  });
  const model = p?.startedFromProject;
  if (!model || !model.publishedAt || model.hiddenAt) return null;
  const [members, plan] = await Promise.all([
    prisma.projectMember.findMany({
      where: { projectId: model.id, lesson: { not: null } },
      select: { lesson: true, user: { select: { name: true } } },
      take: 6,
    }),
    prisma.projectPlan.findUnique({ where: { projectSlug: model.slug }, select: { learnings: true } }),
  ]);
  const lessons = [
    ...members.filter((m) => m.lesson?.trim()).map((m) => ({ text: m.lesson!.trim(), who: m.user.name })),
    ...(plan?.learnings?.trim() ? [{ text: plan.learnings.trim(), who: null }] : []),
  ];
  return { slug: model.slug, title: model.title, lessons };
}
