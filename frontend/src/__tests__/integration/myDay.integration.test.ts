// Min dag (#1044): my own order is saved for me alone, never touches the
// board, and what is told beside it is told about the one who did the work.
import { prisma } from "@/lib/prisma";

let me = "";
jest.mock("../../auth", () => ({ auth: async () => (me ? { user: { id: me, name: "x" } } : null) }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key, getFormatter: async () => ({ number: String }) }));

import { placeInDay, remindMe, resetMyDay, saveDayPlan } from "@/app/[locale]/my-goodtribes/day-actions";
import { getDayAround } from "@/lib/dayAround";
import { getMyDay } from "@/lib/myDay";
import { resolveThanksTarget } from "@/lib/thanks";

const s = `${process.pid}-day`;
const ids: Record<string, string> = {};
let project: { id: string; slug: string };
let card = "";
let done = "";

beforeAll(async () => {
  for (const k of ["Anna", "Folke", "Gunnel"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
  project = await prisma.project.create({ data: { slug: `p-${s}`, title: "Promenad", phase: "PILOT", ownerId: ids.Anna, tags: [], sdgGoals: [4], publishedAt: new Date() } });
  await prisma.projectMember.createMany({ data: [{ projectId: project.id, userId: ids.Anna, role: "FOUNDER" }, { projectId: project.id, userId: ids.Folke, role: "MEMBER" }] });
  const make = (title: string, column: string, assigneeId: string) => prisma.kanbanCard.create({ data: { projectSlug: project.slug, title, column, assigneeId, createdById: ids.Anna, dueDate: new Date("2026-01-01") } });
  card = (await make("Ring skolan", "TODO", ids.Anna)).id;
  await make("Granska mig", "REVIEW", ids.Folke);
  done = (await make("Måla skylten", "DONE", ids.Folke)).id;
  await prisma.activityEvent.create({ data: { userId: ids.Anna, projectId: project.id, type: "task_completed", payload: { cardId: done, title: "Måla skylten" } } });
});
beforeEach(() => { me = ids.Anna; });
afterAll(async () => {
  await prisma.activityEvent.deleteMany({ where: { projectId: project.id } });
  await prisma.kanbanCard.deleteMany({ where: { projectSlug: project.slug } });
  await prisma.project.delete({ where: { id: project.id } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
});
const day = async (who = "Anna") => (await getMyDay(ids[who], null)).day;

it("starts from the rules, with what waits for my answer in Gör nu", async () => {
  expect((await day()).now.map((x) => [x.kind, x.title])).toEqual([["task", "Ring skolan"], ["answer", "Granska mig"]]);
});

it("keeps where I put it, for me alone, and leaves the board alone", async () => {
  const before = await prisma.kanbanCard.findUnique({ where: { id: card } });
  expect(await placeInDay(`task:${card}`, "later")).toEqual({ ok: true });
  expect((await day()).later).toMatchObject([{ id: card, reason: "overdue", chosen: true }]);
  expect(await prisma.kanbanCard.findUnique({ where: { id: card } })).toEqual(before);
  expect(await prisma.notification.count({ where: { userId: { in: Object.values(ids) } } })).toBe(0);
  me = ids.Folke;
  await resetMyDay();
  expect((await day()).later).toHaveLength(1);
  me = ids.Anna;
  await resetMyDay();
  expect((await day()).now[0]).toMatchObject({ id: card, chosen: false });
});

it("lets Påminn senare and a move of my own replace each other", async () => {
  await placeInDay(`task:${card}`, "later");
  expect(await remindMe(`task:${card}`, "week")).toMatchObject({ ok: true });
  expect((await day()).later[0]).toMatchObject({ reason: "putOff", chosen: false });
  await placeInDay(`task:${card}`, "plan");
  expect((await day()).plan[0]).toMatchObject({ id: card, until: null });
  await resetMyDay();
});

it("saves at most three stars and only for today", async () => {
  const keys = ["task:a", "task:b", "task:c", "task:d"];
  expect(await saveDayPlan({ goal: " En lokal ", stars: keys })).toMatchObject({ ok: false });
  expect(await saveDayPlan({ goal: " En lokal ", stars: keys.slice(0, 3) })).toEqual({ ok: true });
  expect(await getMyDay(ids.Anna, null)).toMatchObject({ goal: "En lokal", stars: keys.slice(0, 3) });
  await prisma.dayPlan.update({ where: { userId: ids.Anna }, data: { day: "2026-01-01" } });
  expect(await getMyDay(ids.Anna, null)).toMatchObject({ goal: "", stars: [] });
});

it("refuses anyone not logged in, and what isn't a row", async () => {
  expect(await placeInDay("no key", "now")).toMatchObject({ ok: false });
  expect(await placeInDay("task:a", "NOW" as "now")).toMatchObject({ ok: false });
  me = "";
  for (const res of [await placeInDay("task:a", "now"), await resetMyDay(), await saveDayPlan({ goal: "", stars: [] }), await remindMe("task:a", "week")]) expect(res.ok).toBe(false);
});

it("tells who did the work, not who approved it, and thanks that person", async () => {
  const around = await getDayAround(ids.Anna, [project], [project.id]);
  expect(around.events).toMatchObject([{ kind: "done", title: "Måla skylten", who: { id: ids.Folke } }]);
  expect(await resolveThanksTarget("activityEvent", around.events[0].id)).toMatchObject({ recipientId: ids.Folke });
  // Never my own work back to me, and nothing from projects I'm not in.
  expect((await getDayAround(ids.Folke, [project], [])).events).toEqual([]);
  expect((await getDayAround(ids.Gunnel, [], [])).events).toEqual([]);
});
