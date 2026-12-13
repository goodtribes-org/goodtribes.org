import { prisma } from "@/lib/prisma";
import { ROUTE_PATTERNS } from "@/lib/routePatterns.generated";
import { routePattern, stockholmDay, visitEventPage } from "@/lib/pageVisitRules";

// Besök per sida och dag (målbilden, beslut 5, #683): counting and reading.

/** Counts one visit to a page address under its route pattern. */
export async function recordPageVisit(pathname: string, now = new Date()): Promise<string> {
  return countPage(routePattern(pathname, ROUTE_PATTERNS), now);
}

/** Counts one event (VISIT_EVENTS), or nothing for an unknown key. */
export async function recordVisitEvent(event: unknown, now = new Date()): Promise<string | null> {
  const page = visitEventPage(event);
  return page ? countPage(page, now) : null;
}

async function countPage(page: string, now: Date): Promise<string> {
  const day = stockholmDay(now);
  // One statement, so two visits at the same moment both count.
  await prisma.$executeRaw`INSERT INTO "PageVisit" ("day", "page", "count") VALUES (${day}::date, ${page}, 1)
    ON CONFLICT ("day", "page") DO UPDATE SET "count" = "PageVisit"."count" + 1`;
  return page;
}

export type PageVisitRow = { page: string; total: number; days: number; last: Date | null };

/** Visits per page over the last `days` days, every page of the app included (unvisited ones with 0). */
export async function pageVisitReport(days = 30, now = new Date()): Promise<{ since: Date; rows: PageVisitRow[]; total: number }> {
  const since = new Date(stockholmDay(now).getTime() - (days - 1) * 86_400_000);
  const grouped = await prisma.pageVisit.groupBy({
    by: ["page"],
    where: { day: { gte: since } },
    _sum: { count: true },
    _count: { _all: true },
    _max: { day: true },
  });
  const byPage = new Map(grouped.map((g) => [g.page, g]));
  const pages = new Set<string>([...ROUTE_PATTERNS.filter((p) => p !== "/[...rest]"), ...grouped.map((g) => g.page)]);
  const rows = [...pages].map((page) => {
    const g = byPage.get(page);
    return { page, total: g?._sum.count ?? 0, days: g?._count._all ?? 0, last: g?._max.day ?? null };
  });
  rows.sort((a, b) => b.total - a.total || a.page.localeCompare(b.page));
  return { since, rows, total: rows.reduce((s, r) => s + r.total, 0) };
}
