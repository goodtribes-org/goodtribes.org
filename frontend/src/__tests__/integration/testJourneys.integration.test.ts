import { prisma } from "@/lib/prisma";
import { createJourney, deleteOldJourneys, openJourney, tell } from "@/lib/testJourneys";

const until = () => new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
const make = async () => { expect(await createJourney("Test Person", until())).toBe(true); return prisma.testJourney.findFirstOrThrow({ orderBy: { number: "desc" } }); };
const notes = (journeyId: string) => prisma.testJourneyNote.findMany({ where: { journeyId }, orderBy: { createdAt: "asc" } });
const made: string[] = [];
const journey = async () => { const j = await make(); made.push(j.id); return j; };
afterAll(async () => { await prisma.testJourney.deleteMany({ where: { id: { in: made } } }); await prisma.$disconnect(); });

test("opening the link writes nothing, and nothing is saved before a yes", async () => {
  const j = await journey();
  expect((await openJourney(j.token))?.hostName).toBe("Test");
  await tell(j.token, { op: "page", path: "/sv", seconds: 5, task: 0 });
  await tell(j.token, { op: "answer", task: 0, question: 0, text: "x" });
  expect((await openJourney(j.token))?.state.started).toBe(false);
  expect(await notes(j.id)).toHaveLength(0);
});

test("with a yes the page is kept as a pattern, never the address", async () => {
  const j = await journey();
  await tell(j.token, { op: "start", watch: true });
  await tell(j.token, { op: "page", path: "/sv/projects/min-hemliga-drom?x=1", seconds: 5, task: 0 });
  expect((await notes(j.id)).map((n) => n.page)).toEqual(["/projects/[slug]"]);
});

test("only answers: no page is kept, not even where they got stuck", async () => {
  const j = await journey();
  await tell(j.token, { op: "start", watch: false });
  await tell(j.token, { op: "page", path: "/sv", seconds: 5, task: 0 });
  await tell(j.token, { op: "stuck", path: "/sv", task: 0, text: "Hittar inte" });
  expect((await notes(j.id)).map((n) => [n.kind, n.page])).toEqual([["STUCK", null]]);
});

test("two quick taps are one answer, and an old one changes nothing", async () => {
  const j = await journey();
  await tell(j.token, { op: "start", watch: false });
  const say = () => tell(j.token, { op: "answer", task: 0, question: 0, text: "En gång" });
  await Promise.all([say(), say(), say()]);
  expect(await say()).toMatchObject({ task: 0, question: 1 });
  expect(await notes(j.id)).toHaveLength(1);
});

test("stopping leads to the last questions, and wiping removes everything", async () => {
  const j = await journey();
  await tell(j.token, { op: "start", watch: true });
  await tell(j.token, { op: "answer", task: 0, question: 0, text: "Hej" });
  expect(await tell(j.token, { op: "stop" })).toMatchObject({ task: 3, question: 0, stopped: true });
  for (const question of [0, 1, 2]) await tell(j.token, { op: "answer", task: 3, question, text: "" });
  expect((await openJourney(j.token))?.state.done).toBe(true);
  expect(await tell(j.token, { op: "wipe" })).toMatchObject({ wiped: true });
  await tell(j.token, { op: "stuck", task: 0, text: "Efteråt" });
  expect(await notes(j.id)).toHaveLength(0);
});

test("a late link can't be started, and the sweep deletes on the day", async () => {
  const j = await journey();
  await prisma.testJourney.update({ where: { id: j.id }, data: { openUntil: new Date(Date.now() - 1000) } });
  expect((await openJourney(j.token))?.late).toBe(true);
  expect(await tell(j.token, { op: "start", watch: true })).toBeNull();
  await prisma.testJourney.update({ where: { id: j.id }, data: { deleteAt: new Date(Date.now() - 1000) } });
  expect(await openJourney(j.token)).toBeNull();
  expect(await deleteOldJourneys()).toBeGreaterThanOrEqual(1);
  expect(await prisma.testJourney.findUnique({ where: { id: j.id } })).toBeNull();
});
