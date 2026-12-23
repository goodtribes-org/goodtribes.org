import type { Locale } from "next-intl";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { listOpenDreams } from "@/lib/openDreams";
import { getFoundingStoryData } from "@/lib/impactReports";
import { FIRST_TASK_TIMES, parseFirstTaskFilters, searchFirstTasks } from "@/lib/firstTasks";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { PUBLIC_CHALLENGE_WHERE } from "@/lib/challenges";
import { publicCallWhere } from "@/lib/fundingCalls/public";

export const FOUNDING_PROJECT_SLUG = "infos-datordonation";
const PROJECTS = 4;
const TASKS = 3;
const DREAMS = 3;

// What the start page shows (#939): a few real things per value, each read
// through the same public filter as the page that lists them all.
export async function getStartPageData(locale: Locale) {
  // Published, not hidden or archived. Open dreams have their own section, and
  // so does the founding project.
  const live = { ...PUBLIC_PROJECT_WHERE, archivedAt: null, openForHelpAt: null, slug: { not: FOUNDING_PROJECT_SLUG } } satisfies Prisma.ProjectWhereInput;
  const projects = (where: Prisma.ProjectWhereInput) =>
    prisma.project.findMany({
      where: { ...live, ...where },
      orderBy: { updatedAt: "desc" },
      take: PROJECTS,
      select: {
        id: true, slug: true, title: true, summary: true, description: true, contentLocale: true,
        imageUrl: true, sdgGoals: true, phase: true, ownerId: true,
        members: { where: { role: { not: "FOLLOWER" } }, select: { userId: true } },
        translations: locale === routing.defaultLocale ? false : { where: { locale } },
      },
    });
  const filters = parseFirstTaskFilters({});

  const [moving, starting, rest, quarter, short, any, dreams, founding, foundingProject, calls, challenges] = await Promise.all([
    // Projects with a picture that have come some way first, then new ones.
    projects({ imageUrl: { not: null }, phase: { notIn: ["IDEA", "SPRINT"] } }),
    projects({ imageUrl: { not: null }, phase: { in: ["IDEA", "SPRINT"] } }),
    projects({ imageUrl: null }),
    searchFirstTasks({ ...filters, time: "quarter" }, { take: TASKS }),
    searchFirstTasks({ ...filters, time: "short" }, { take: TASKS * 2 }),
    searchFirstTasks(filters, { take: TASKS * 3 }),
    listOpenDreams({ take: DREAMS }),
    getFoundingStoryData(FOUNDING_PROJECT_SLUG),
    prisma.project.findFirst({ where: { ...PUBLIC_PROJECT_WHERE, slug: FOUNDING_PROJECT_SLUG }, select: { title: true, imageUrl: true } }),
    prisma.fundingCall.count({ where: publicCallWhere() }),
    prisma.challenge.count({ where: { ...PUBLIC_CHALLENGE_WHERE, closesAt: { gt: new Date() } } }),
  ]);

  const rank = (time: (typeof FIRST_TASK_TIMES)[number] | null) => (time ? FIRST_TASK_TIMES.indexOf(time) : FIRST_TASK_TIMES.length);
  const tasks = [...new Map([...quarter.items, ...short.items, ...any.items].map((t) => [t.id, t])).values()]
    .sort((a, b) => rank(a.time) - rank(b.time))
    .slice(0, TASKS);

  return {
    tasks,
    dreams,
    founding: founding && { ...founding, image: foundingProject?.imageUrl ?? null },
    hasCalls: calls > 0,
    hasChallenges: challenges > 0,
    projects: [...moving, ...starting, ...rest].slice(0, PROJECTS).map((p) => ({
      slug: p.slug,
      imageUrl: p.imageUrl,
      sdg: p.sdgGoals[0] ?? null,
      phase: p.phase,
      people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size,
      ...resolveProjectContent(p, p.translations, locale),
    })),
  };
}

export type StartPageData = Awaited<ReturnType<typeof getStartPageData>>;
