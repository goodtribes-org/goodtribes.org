import { prisma } from "@/lib/prisma";
import type { FirstTaskTime } from "@prisma/client";
import { NOT_BLOCKED } from "@/lib/firstTasks";
import { TAKEABLE } from "@/lib/taskScope";
import { cardWorth } from "@/lib/projectTimeline";

// A new member's way in (#1000): one open first task (#277), before the
// project's own next step. Over as soon as they have handed something in;
// nobody is given a task, they look at it and take it themselves.
export type FirstHelp =
  | { state: "offer"; card: { id: string; title: string; time: FirstTaskTime | null; worth: number }; more: boolean }
  | { state: "mine"; card: { id: string; title: string } }
  | { state: "others" }
  | { state: "none" };

const TIMES: (FirstTaskTime | null)[] = ["MIN15", "MIN30", "HOUR1", "HOURS2_4", "RECURRING", null];

export async function loadFirstHelp(projectSlug: string, userId: string): Promise<FirstHelp | null> {
  const mine = await prisma.kanbanCard.findMany({ where: { projectSlug, assigneeId: userId }, select: { id: true, title: true, column: true }, orderBy: { createdAt: "asc" }, take: 20 });
  if (mine.some((c) => c.column === "REVIEW" || c.column === "DONE")) return null;
  if (mine.length) return { state: "mine", card: { id: mine[0].id, title: mine[0].title } };
  const free = { projectSlug, assigneeId: null, column: { in: TAKEABLE }, source: { not: "github" }, ...NOT_BLOCKED };
  const [first, count] = await Promise.all([
    prisma.kanbanCard.findMany({
      where: { ...free, openToPublic: true },
      orderBy: { createdAt: "asc" },
      take: 20,
      select: { id: true, title: true, firstTaskTime: true, priority: true, lockedTokenValue: true },
    }),
    prisma.kanbanCard.count({ where: free }),
  ]);
  const best = [...first].sort((a, b) => TIMES.indexOf(a.firstTaskTime) - TIMES.indexOf(b.firstTaskTime))[0];
  if (best) return { state: "offer", card: { id: best.id, title: best.title, time: best.firstTaskTime, worth: cardWorth(best) }, more: count > 1 };
  return { state: count > 0 ? "others" : "none" };
}
