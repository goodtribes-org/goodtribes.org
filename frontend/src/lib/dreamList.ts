import type { Locale } from "next-intl";
import type { FirstTaskTime, Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { routing } from "@/i18n/routing";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { shownNeed, type DreamNeed, type DreamRow, type NeedChoice } from "@/lib/dreamListRules";
import { FREE_FIRST_TASK } from "@/lib/firstTasks";
import { countByCountry } from "@/lib/geo";
import { GIVEN_CARD_SELECT, type GivenDreamCardData } from "@/lib/givenDreams";
import { LIST_REVALIDATE_SECONDS, PROJECTS_LIST_TAG } from "@/lib/listCache";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Every public dream as one small row, for choosing and sorting
// (lib/dreamListRules.ts). The cards on the page are read by id after that.
export type DreamSearch = { q?: string; category?: string };

const says = (q: string) => ({ contains: q, mode: "insensitive" as const });

export async function readDreamRows({ q, category }: DreamSearch, locale: Locale): Promise<{ rows: DreamRow[]; countries: Record<string, number> }> {
  const [projects, given] = await Promise.all([
    prisma.project.findMany({
      where: {
        ...PUBLIC_PROJECT_WHERE,
        ...(category ? { category } : {}),
        // AND, so the search can never replace a filter that also uses OR.
        ...(q ? { AND: [{ OR: [{ title: says(q) }, { summary: says(q) }, { description: says(q) }, { translations: { some: { locale, OR: [{ title: says(q) }, { summary: says(q) }, { description: says(q) }] } } }] }] } : {}),
      },
      select: {
        id: true, title: true, createdAt: true, updatedAt: true, phase: true, archivedAt: true, abandonedAt: true, openForHelpAt: true, sdgGoals: true, ownerId: true,
        owner: { select: { country: true } },
        members: { where: { role: { not: "FOLLOWER" } }, select: { userId: true } },
        neededSkills: { select: { form: true } },
        translations: locale !== routing.defaultLocale ? { where: { locale }, select: { title: true } } : false,
        _count: { select: { kanbanCards: { where: FREE_FIRST_TASK }, impactReports: { where: { kind: "DELIVERED", verifiedAt: { not: null } } } } },
      },
    }),
    // One given away without a name has no category.
    category ? [] : prisma.givenDream.findMany({
      where: { status: "SHOWN", ...(q ? { text: says(q) } : {}) },
      select: { id: true, text: true, createdAt: true, _count: { select: { projects: { where: PUBLIC_PROJECT_WHERE } } } },
    }),
  ]);
  const rows: DreamRow[] = [
    ...projects.map((p): DreamRow => ({
      kind: "project", id: p.id, title: (p.translations as { title: string }[] | undefined)?.[0]?.title ?? p.title,
      created: p.createdAt.getTime(), updated: p.updatedAt.getTime(), phase: p.phase, archived: !!p.archivedAt,
      tasks: p._count.kanbanCards, seeksDriver: !!p.abandonedAt, open: !!p.openForHelpAt && (p.phase === "IDEA" || p.phase === "SPRINT"),
      skills: p.neededSkills.length, forms: p.neededSkills.flatMap((s) => (s.form ? [s.form] : [])),
      results: p._count.impactReports, people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size, sdgGoals: p.sdgGoals,
    })),
    ...given.map((g): DreamRow => ({
      kind: "given", id: g.id, title: g.text, created: g.createdAt.getTime(), updated: g.createdAt.getTime(), phase: "IDEA", archived: false,
      tasks: 0, seeksDriver: g._count.projects === 0, open: true, skills: 0, forms: [], results: 0, people: 0, sdgGoals: [],
    })),
  ];
  return { rows, countries: countByCountry(projects.map((p) => p.owner.country)) };
}
export const loadDreamRows = unstable_cache(readDreamRows, ["dream-rows-1"], { tags: [PROJECTS_LIST_TAG], revalidate: LIST_REVALIDATE_SECONDS });

const CARD_SELECT = {
  id: true, slug: true, title: true, summary: true, description: true, contentLocale: true, phase: true, archivedAt: true, imageUrl: true, sdgGoals: true,
  neededSkills: { select: { skill: { select: { name: true } } } },
} satisfies Prisma.ProjectSelect;

/** What the card says it needs, with the figures behind it. */
export type CardNeed = { kind: DreamNeed; tasks: number; shortest: FirstTaskTime | null };
type ProjectCardData = Omit<Prisma.ProjectGetPayload<{ select: typeof CARD_SELECT }>, "contentLocale"> & { lang: string; people: number; need: CardNeed };
export type DreamCardData = { kind: "project"; id: string; project: ProjectCardData } | { kind: "given"; id: string; dream: GivenDreamCardData };

/** The cards for a page's rows, in the same order. Read through the public filter again: a row can be a minute old. */
export async function loadDreamCards(rows: DreamRow[], locale: Locale, asked?: NeedChoice): Promise<DreamCardData[]> {
  const ids = (kind: DreamRow["kind"]) => rows.filter((r) => r.kind === kind).map((r) => r.id);
  const [projects, given] = await Promise.all([
    prisma.project.findMany({
      where: { ...PUBLIC_PROJECT_WHERE, id: { in: ids("project") } },
      select: {
        ...CARD_SELECT,
        translations: { where: { locale } },
        kanbanCards: { where: FREE_FIRST_TASK, select: { firstTaskTime: true }, orderBy: { firstTaskTime: "asc" } },
      },
    }),
    ids("given").length ? prisma.givenDream.findMany({ where: { status: "SHOWN", id: { in: ids("given") } }, select: GIVEN_CARD_SELECT }) : [],
  ]);
  return rows.flatMap((r): DreamCardData[] => {
    if (r.kind === "given") return given.filter((g) => g.id === r.id).map((dream) => ({ kind: "given", id: r.id, dream }));
    return projects.filter((p) => p.id === r.id).map(({ kanbanCards, translations, ...p }) => ({
      kind: "project", id: r.id,
      project: {
        ...p, ...resolveProjectContent(p, translations, locale), people: r.people,
        need: { kind: shownNeed({ ...r, tasks: kanbanCards.length }, asked), tasks: kanbanCards.length, shortest: kanbanCards[0]?.firstTaskTime ?? null },
      },
    }));
  });
}
