import type { Locale } from "next-intl";
import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { getFoundingStoryData } from "@/lib/impactReports";
import { FREE_FIRST_TASK, parseFirstTaskFilters, searchFirstTasks, type FirstTaskListItem } from "@/lib/firstTasks";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { getProjectJourney } from "@/lib/projectJourney";
import { PUBLIC_CHALLENGE_WHERE } from "@/lib/challenges";
import { publicCallWhere } from "@/lib/fundingCalls/public";
import { skillName } from "@/lib/skillNames";
import { toProxyUrl } from "@/lib/storageUrl";
import { pickTasks } from "./pickTasks";
import { regionOf, type Place, type Region } from "./worldPlaces";

export const FOUNDING_PROJECT_SLUG = "infos-datordonation";
const OWN_PROJECT_SLUG = "goodtribes";
const PROJECTS = 10;
const TASKS = 10;
const DREAMS = 4;
const DREAM_PHASES = { in: ["IDEA", "SPRINT"] } satisfies Prisma.ProjectWhereInput["phase"];
// Agents and deleted accounts aren't people.
const PERSON = { NOT: { email: { endsWith: ".invalid" } } } satisfies Prisma.UserWhereInput;

export type StartProject = {
  slug: string; title: string; summary: string | null; lang: string | undefined; image: string | null; sdg: number | null;
  /** Those who chose to show their profile and have a picture. */
  people: { name: string; image: string }[];
  count: number; skills: string[]; openTasks: number; stepKey: string | null;
};
export type StartTask = {
  id: string; title: string; why: string | null; time: NonNullable<FirstTaskListItem["time"]>; place: string | null; tokens: number;
  project: { slug: string; title: string; lang: string; image: string | null };
};

// The step a project is on takes many questions to the database, and changes seldom.
const stepOf = unstable_cache(async (id: string, slug: string, phase: string) => (await getProjectJourney({ id, slug, phase })).nextStepKey, ["start-page-step"], { revalidate: 600 });
const image = (url: string | null) => (url ? toProxyUrl(url) : null);

// What the start page shows (#939, #1020): real things from the platform, each
// read through the same public filter as the page that lists them all.
export async function getStartPageData(locale: Locale) {
  // Published, not hidden or archived. The founding project has its own section.
  const live = { ...PUBLIC_PROJECT_WHERE, archivedAt: null, slug: { not: FOUNDING_PROJECT_SLUG } } satisfies Prisma.ProjectWhereInput;
  const translations = locale === routing.defaultLocale ? (false as const) : { where: { locale } };
  const projects = (where: Prisma.ProjectWhereInput) =>
    prisma.project.findMany({
      where: { ...live, openForHelpAt: null, ...where },
      orderBy: { updatedAt: "desc" },
      take: PROJECTS,
      select: {
        id: true, slug: true, title: true, summary: true, description: true, contentLocale: true,
        imageUrl: true, sdgGoals: true, phase: true,
        neededSkills: { select: { skill: { select: { name: true } } }, take: 3 },
        members: { where: { role: { not: "FOLLOWER" }, user: PERSON }, orderBy: { joinedAt: "asc" }, select: { user: { select: { name: true, image: true, showProfile: true } } } },
        _count: { select: { kanbanCards: { where: FREE_FIRST_TASK } } },
        translations,
      },
    });
  const filters = parseFirstTaskFilters({});

  const [moving, led, starting, rest, quarter, short, any, seeking, founding, foundingProject, ownProject, organisations, calls, challenges] = await Promise.all([
    // With a picture: those that have come some way, then those a person leads.
    projects({ imageUrl: { not: null }, phase: { notIn: DREAM_PHASES.in } }),
    projects({ imageUrl: { not: null }, phase: DREAM_PHASES, owner: PERSON }),
    projects({ imageUrl: { not: null }, phase: DREAM_PHASES }),
    projects({ imageUrl: null }),
    searchFirstTasks({ ...filters, time: "quarter" }, { take: TASKS }),
    searchFirstTasks({ ...filters, time: "short" }, { take: TASKS * 2 }),
    searchFirstTasks(filters, { take: TASKS * 2 }),
    // Looking for someone: open to be taken on, asking for skills, or with a
    // first task free. The open ones first.
    prisma.project.findMany({
      where: { ...live, phase: DREAM_PHASES, OR: [{ openForHelpAt: { not: null } }, { neededSkills: { some: {} } }, { kanbanCards: { some: FREE_FIRST_TASK } }] },
      orderBy: [{ openForHelpAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      take: PROJECTS + DREAMS,
      select: { slug: true, title: true, summary: true, description: true, contentLocale: true, imageUrl: true, translations },
    }),
    getFoundingStoryData(FOUNDING_PROJECT_SLUG),
    prisma.project.findFirst({ where: { ...PUBLIC_PROJECT_WHERE, slug: FOUNDING_PROJECT_SLUG }, select: { title: true, imageUrl: true } }),
    prisma.project.findFirst({ where: { ...PUBLIC_PROJECT_WHERE, slug: OWN_PROJECT_SLUG }, select: { title: true } }),
    prisma.organisation.findMany({ where: { isPublic: true, verified: true, country: { not: null } }, orderBy: { createdAt: "asc" }, take: 100, select: { slug: true, name: true, country: true } }),
    prisma.fundingCall.count({ where: publicCallWhere() }),
    prisma.challenge.count({ where: { ...PUBLIC_CHALLENGE_WHERE, closesAt: { gt: new Date() } } }),
  ]);

  const chosen = [...new Map([...moving, ...led, ...starting, ...rest].map((p) => [p.id, p])).values()].slice(0, PROJECTS);
  const shown = await Promise.all(chosen.map(async (p): Promise<StartProject> => {
    const content = resolveProjectContent(p, p.translations, locale);
    return {
      slug: p.slug, title: content.title, summary: content.summary, lang: content.lang, image: image(p.imageUrl), sdg: p.sdgGoals[0] ?? null,
      people: p.members.flatMap(({ user }) => (user.showProfile && user.name && user.image ? [{ name: user.name.trim().split(/\s+/)[0], image: toProxyUrl(user.image) }] : [])).slice(0, 4),
      count: p.members.length,
      skills: p.neededSkills.map((n) => skillName(n.skill.name, locale)),
      openTasks: p._count.kanbanCards,
      stepKey: await stepOf(p.id, p.slug, p.phase),
    };
  }));

  // Sweden first: the founding project and our own started here.
  const places: Partial<Record<Region, Place[]>> = {};
  for (const o of organisations) {
    const region = regionOf(o.country);
    if (region && (places[region] ??= []).length < 3) places[region].push({ href: `/org/${o.slug}`, title: o.name, kind: "organisation" });
  }
  const europe = (places.europe ??= []);
  if (ownProject) europe.push({ href: `/projects/${OWN_PROJECT_SLUG}`, title: ownProject.title, kind: "project" });
  if (foundingProject) europe.push({ href: `/projects/${FOUNDING_PROJECT_SLUG}`, title: foundingProject.title, kind: "project" });

  return {
    projects: shown,
    // The deck is sorted by how long a task takes, so one without a time isn't in it.
    tasks: pickTasks([...quarter.items, ...short.items, ...any.items].filter((x) => x.time), TASKS).map((x): StartTask => ({
      id: x.id, title: x.title, why: x.why, time: x.time!, place: x.place, tokens: x.tokens,
      project: { slug: x.project.slug, title: x.project.title, lang: x.project.lang, image: image(x.project.imageUrl) },
    })),
    dreams: seeking
      .filter((d) => !shown.slice(0, 6).some((p) => p.slug === d.slug))
      .slice(0, DREAMS)
      .map((d) => { const c = resolveProjectContent(d, d.translations, locale); return { slug: d.slug, title: c.title, summary: c.summary, lang: c.lang, image: image(d.imageUrl) }; }),
    places,
    founding: founding && { ...founding, image: foundingProject?.imageUrl ?? null },
    hasCalls: calls > 0,
    hasChallenges: challenges > 0,
  };
}

export type StartPageData = Awaited<ReturnType<typeof getStartPageData>>;
