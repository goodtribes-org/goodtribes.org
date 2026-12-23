import type { Locale } from "next-intl";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Våra resultat (/hall-of-impact): the public projects with a delivered result
// GoodTribes has reviewed, and the other ones that are finished or in the
// Impact phase, with their own figures.
export async function getResults(locale: Locale) {
  const reviewed = { verifiedAt: { not: null }, kind: "DELIVERED" } as const;
  const rows = await prisma.project.findMany({
    where: { ...PUBLIC_PROJECT_WHERE, OR: [{ impactReports: { some: reviewed } }, { phase: "IMPACT" }, { archivedAt: { not: null } }] },
    select: {
      slug: true, title: true, summary: true, description: true, contentLocale: true, imageUrl: true, sdgGoals: true, archivedAt: true, ownerId: true,
      members: { where: { role: { not: "FOLLOWER" } }, select: { userId: true } },
      // Same order as the start page: totals first, never by size (different units).
      impactReports: { where: reviewed, orderBy: [{ isCumulative: "desc" }, { createdAt: "asc" }, { id: "asc" }] },
      impactMetrics: { where: { currentValue: { gt: 0 } }, orderBy: { createdAt: "asc" }, take: 1, select: { label: true, unit: true, currentValue: true } },
      translations: locale === routing.defaultLocale ? false : { where: { locale } },
    },
    // Most recently finished first (målbilden: no maturity score, no ranking).
    orderBy: [{ archivedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
  });
  const projects = rows.map((p) => ({
    ...p,
    ...resolveProjectContent(p, p.translations, locale),
    people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size,
  }));
  return {
    reviewed: projects.filter((p) => p.impactReports.length > 0),
    others: projects.filter((p) => p.impactReports.length === 0),
  };
}

export type ResultProject = Awaited<ReturnType<typeof getResults>>["others"][number];
