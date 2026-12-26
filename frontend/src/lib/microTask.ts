import type { Prisma, PrismaClient } from "@prisma/client";

// En öppen mikrouppgift i varje nytt projekt (målbilden, beslut 8, Niklas
// 2026-12-11): Drömguiden suggests one, ticked from the start, and the
// founder may untick it. It is an ordinary first task (#284): open to anyone
// (openToPublic), 15 minutes, on the board in the Dröm phase. A draft's task
// is seen by others once the dream is published, like any first task.

type Db = PrismaClient | Prisma.TransactionClient;

const MICRO_TASK = {
  sv: {
    title: "Läs drömmen och säg vad du tycker",
    why: "En blick utifrån visar om det går fram vem drömmen är till för och varför den behövs. Ett par meningar räcker.",
  },
  en: {
    title: "Read the dream and say what you think",
    why: "A fresh pair of eyes shows whether it comes across who the dream is for and why it is needed. A couple of sentences is enough.",
  },
} as const;

// It is for someone who reads the dream with new eyes, so whoever wrote the
// dream can't take it or be paid for it (Niklas, 2026-12-26), and the project
// never waits for it: while nobody has taken it, it isn't counted as work left.
const TITLES: string[] = [MICRO_TASK.sv.title, MICRO_TASK.en.title];
type Asked = { title?: string; createdById?: string };
export const isMicroTask = (c: Asked) => !!c.title && TITLES.includes(c.title);
export const isForOthers = (c: { title: string | undefined; createdById: string | undefined }, userId: string | null | undefined) => !!userId && c.createdById === userId && isMicroTask(c);
/** NOT_WAITED_FOR for a card one already has. */
export const isNotWaitedFor = (c: { title: string; column: string; assigneeId?: string | null; forMany?: boolean; forManyFromId?: string | null }) =>
  c.column !== "DONE" && (!!c.forMany || !!c.forManyFromId || (isMicroTask(c) && !c.assigneeId));
/** Never finished or paid (#1010): the task open to several itself, and a card of it that was given back. */
export const staysPut = (c: { assigneeId?: string | null; forMany?: boolean; forManyFromId?: string | null }) => !!c.forMany || (!!c.forManyFromId && !c.assigneeId);
export const OWN_DREAM = "own_dream";
export const OWN_DREAM_MESSAGE = "Uppgiften är till för någon annan än den som skrev drömmen. Projektet går vidare även om ingen tar den.";
/** Prisma: leaves out the task nobody has taken, and a task open to several with everyone still at it (#1010). */
export const NOT_WAITED_FOR = { NOT: { column: { not: "DONE" }, OR: [{ title: { in: TITLES }, assigneeId: null }, { forMany: true }, { forManyFromId: { not: null } }] } } satisfies Prisma.KanbanCardWhereInput;

export function microTaskText(locale: string | null | undefined) {
  return locale === "en" ? MICRO_TASK.en : MICRO_TASK.sv;
}

export async function createMicroTask(db: Db, p: { projectSlug: string; ownerId: string; contentLocale?: string | null }) {
  const text = microTaskText(p.contentLocale);
  return db.kanbanCard.create({
    data: {
      projectSlug: p.projectSlug,
      title: text.title,
      column: "TODO",
      createdById: p.ownerId,
      phase: "IDEA",
      openToPublic: true,
      firstTaskWhy: text.why,
      firstTaskTime: "MIN15",
    },
  });
}
