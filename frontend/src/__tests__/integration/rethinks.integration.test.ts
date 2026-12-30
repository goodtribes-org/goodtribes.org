// "Vi har tänkt om" (#1100): the texts, one paid rethink per phase and month, and paid once by someone else.
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), notFound: jest.fn() }));

import { readerFor } from "@/lib/openWork";
import { saveLeanCanvasField } from "@/lib/projectTextSave";
import { asksRethink, boxBefore, loadRethinks, readRethink, saveRethink, textBefore, type RethinkInput } from "@/lib/rethinks";

const s = `${process.pid}-rethink`;
const ids: Record<string, string> = {};
const slug = `r-${s}`;
let project = { id: "", slug };
const OLD = "En app där eleverna röstar på veckans mat";
const NEW = "Två klasser provar att äta en timme senare";
const title = { title: (f: string[]) => f.join(",") };
const input = (x: Partial<RethinkInput> = {}): RethinkInput => ({ believed: "Maten var inte god", learned: "Lunchen är för tidig", how: "INTERVIEW", insightById: ids.Amir, me: ids.Leila, open: true, changes: [{ field: "leanCanvas.solution", seen: OLD, after: NEW }], ...x });
const save = (who: string, x?: Partial<RethinkInput>) => saveRethink(ids[who], slug, input({ me: ids[who], ...x }), title);
const idOf = (r: Awaited<ReturnType<typeof save>>) => { if (!r.ok) throw new Error(r.error); return r.id; };
const canvas = () => prisma.leanCanvas.findUniqueOrThrow({ where: { projectSlug: slug } });
const ledger = () => prisma.tokenLedger.findMany({ where: { projectSlug: slug }, select: { userId: true, tokens: true }, orderBy: { tokens: "asc" } });

beforeAll(async () => {
  // CI builds its database from the schema, which can't say a CHECK: add the migration's own.
  const sql = readFileSync(join(process.cwd(), "prisma/migrations/20261230230000_rethinks/migration.sql"), "utf8");
  const checks = [...sql.matchAll(/ALTER TABLE "Rethink" ADD CONSTRAINT "(\w+)" CHECK[^;]+;/g)];
  if (checks.length !== 2) throw new Error("the migration's checks are missing");
  for (const [add, name] of checks) {
    await prisma.$executeRawUnsafe(`ALTER TABLE "Rethink" DROP CONSTRAINT IF EXISTS "${name}"`);
    await prisma.$executeRawUnsafe(add);
  }
  for (const k of ["Leila", "Amir", "Sara", "Ute"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
  project = { id: (await prisma.project.create({ data: { slug, title: "Lunchresterna", ownerId: ids.Leila, tags: [], sdgGoals: [], publishedAt: new Date() } })).id, slug };
});
beforeEach(async () => {
  await prisma.projectMember.deleteMany({ where: { projectId: project.id } });
  await prisma.projectMember.createMany({ data: [{ projectId: project.id, userId: ids.Leila, role: "FOUNDER" }, { projectId: project.id, userId: ids.Amir, role: "MEMBER" }, { projectId: project.id, userId: ids.Sara, role: "MEMBER" }, { projectId: project.id, userId: ids.Ute, role: "FOLLOWER" }] });
  await prisma.rethink.deleteMany({ where: { projectId: project.id } });
  await prisma.projectDecision.deleteMany({ where: { projectId: project.id } });
  await prisma.tokenLedger.deleteMany({ where: { projectSlug: slug } });
  await prisma.leanCanvasVersion.deleteMany({ where: { projectSlug: slug } });
  await prisma.fieldProvenance.deleteMany({ where: { projectId: project.id } });
  await prisma.leanCanvas.deleteMany({ where: { projectSlug: slug } });
  await saveLeanCanvasField(slug, project.id, "solution", OLD, ids.Leila);
});
afterAll(async () => {
  await prisma.project.deleteMany({ where: { slug } });
  await prisma.notification.deleteMany({ where: { userId: { in: Object.values(ids) } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
});

test("the text changes at once with a version, a decision and word to the team, and nothing is paid yet", async () => {
  const id = idOf(await save("Leila"));
  expect((await canvas()).solution).toBe(NEW);
  expect(await prisma.leanCanvasVersion.count({ where: { projectSlug: slug } })).toBe(2);
  const r = await prisma.rethink.findUniqueOrThrow({ where: { id }, include: { decision: true } });
  expect(r.changes).toEqual([{ field: "leanCanvas.solution", before: OLD, after: NEW }]);
  expect(r.decision).toMatchObject({ why: "Lunchen är för tidig", decidedById: ids.Leila });
  expect((await prisma.fieldProvenance.findFirstOrThrow({ where: { projectId: project.id, field: "solution" } })).status).toBe("ANTAR");
  expect(await prisma.notification.count({ where: { type: "rethink_written", userId: { in: [ids.Sara, ids.Amir] }, url: { endsWith: id } } })).toBe(2);
  expect(await ledger()).toEqual([]);
});

test("someone else reads it: 10 and 10, once, and nothing to the reader", async () => {
  const id = idOf(await save("Leila"));
  for (const who of ["Leila", "Amir", "Ute"]) expect(await readRethink(ids[who], id)).toEqual({ ok: false, error: "not_allowed" });
  const both = await Promise.all([readRethink(ids.Sara, id), readRethink(ids.Sara, id)]);
  expect(both.filter((r) => r.ok)).toHaveLength(1);
  expect(await readRethink(ids.Sara, id)).toEqual({ ok: false, error: "gone" });
  const rows = await ledger();
  expect(rows.map((r) => r.tokens)).toEqual([10, 10]);
  expect(new Set(rows.map((r) => r.userId))).toEqual(new Set([ids.Leila, ids.Amir]));
});

test("one who did both gets 20, once someone more has joined", async () => {
  await prisma.projectMember.deleteMany({ where: { projectId: project.id, userId: { in: [ids.Amir, ids.Sara] } } });
  const id = idOf(await save("Leila", { insightById: ids.Leila }));
  expect((await loadRethinks(project, ids.Leila, readerFor(true, null)))[0].readers).toEqual([]);
  expect((await readRethink(ids.Sara, id)).ok).toBe(false);
  await prisma.projectMember.create({ data: { projectId: project.id, userId: ids.Sara, role: "MEMBER" } });
  expect((await readRethink(ids.Sara, id)).ok).toBe(true);
  expect(await ledger()).toEqual([{ userId: ids.Leila, tokens: 20 }]);
});

test("the second in the same phase and month is kept without tokens, also when two come at once", async () => {
  await saveLeanCanvasField(slug, project.id, "channels", "Affischer i matsalen varje vecka", ids.Leila);
  const [a, b] = await Promise.all([save("Leila"), save("Leila", { changes: [{ field: "leanCanvas.channels", seen: "Affischer i matsalen varje vecka", after: "Klasslärarna berättar" }] })]);
  const rows = await prisma.rethink.findMany({ where: { id: { in: [idOf(a), idOf(b)] } }, select: { id: true, tokens: true }, orderBy: { tokens: "asc" } });
  expect(rows.map((r) => r.tokens)).toEqual([0, 20]);
  expect((await readRethink(ids.Sara, rows[0].id)).ok).toBe(false);
  expect(await canvas()).toMatchObject({ solution: NEW, channels: "Klasslärarna berättar" });
});

test("a text someone else changed meanwhile is never written over, and nothing is half saved", async () => {
  await saveLeanCanvasField(slug, project.id, "channels", "Affischer", ids.Leila);
  await saveLeanCanvasField(slug, project.id, "solution", "Något nytt från Amir", ids.Amir);
  expect(await save("Leila", { changes: [{ field: "leanCanvas.channels", seen: "Affischer", after: "Lärarna" }, { field: "leanCanvas.solution", seen: OLD, after: NEW }] })).toEqual({ ok: false, error: "changed" });
  expect(await canvas()).toMatchObject({ solution: "Något nytt från Amir", channels: "Affischer" });
  expect(await prisma.rethink.count({ where: { projectId: project.id } })).toBe(0);
  expect(await prisma.projectDecision.count({ where: { projectId: project.id } })).toBe(0);
});

test("only a lead writes, and only about texts and people that belong to the project", async () => {
  for (const who of ["Amir", "Ute"]) expect(await save(who)).toEqual({ ok: false, error: "not_allowed" });
  for (const bad of [{ insightById: ids.Ute }, { learned: " " }, { how: "GUESS" }, { changes: [] }, { changes: [{ field: "project.summary", seen: "x", after: "y" }] }, { changes: [{ field: "leanCanvas.solution", seen: OLD, after: ` ${OLD} ` }] }])
    expect(await save("Leila", bad)).toEqual({ ok: false, error: "invalid" });
  expect((await canvas()).solution).toBe(OLD);
});

test("a box already changed in the canvas: asked about, and what it said is read from the history", async () => {
  const before = await boxBefore(project, "solution");
  await saveLeanCanvasField(slug, project.id, "solution", NEW, ids.Leila);
  expect(await asksRethink(project, "solution", before, NEW, ids.Leila)).toBe(true);
  expect(await asksRethink(project, "solution", { ...before, ownWords: false }, NEW, ids.Leila)).toBe(false);
  expect(await textBefore(project, "leanCanvas.solution", ids.Amir)).toBeNull();
  const change = { field: "leanCanvas.solution", seen: NEW, after: NEW, saved: true };
  const id = idOf(await save("Leila", { changes: [change] }));
  expect((await prisma.rethink.findUniqueOrThrow({ where: { id } })).changes).toEqual([{ field: "leanCanvas.solution", before: OLD, after: NEW }]);
  // The same change can't be told twice.
  expect(await save("Leila", { changes: [change] })).toEqual({ ok: false, error: "changed" });
});

test("the same change is never told twice, not after a new phase, a new month or from two tabs", async () => {
  const change = { field: "leanCanvas.solution", seen: NEW, after: NEW, saved: true };
  // Written on the journey, then tried again from the canvas in the next phase.
  idOf(await save("Leila"));
  await prisma.project.update({ where: { id: project.id }, data: { phase: "PILOT" } });
  expect(await textBefore(project, "leanCanvas.solution", ids.Leila)).toBeNull();
  expect(await save("Leila", { changes: [change] })).toEqual({ ok: false, error: "changed" });
  // The month's place is free again.
  await prisma.rethink.updateMany({ where: { projectId: project.id }, data: { payKey: "IDEA:2020-01" } });
  await prisma.project.update({ where: { id: project.id }, data: { phase: "IDEA" } });
  expect(await save("Leila", { changes: [change] })).toEqual({ ok: false, error: "changed" });
  // A new change of the same box still counts, once, from two tabs at the same time.
  await new Promise((r) => setTimeout(r, 20));
  await saveLeanCanvasField(slug, project.id, "solution", "Vi frågar köket varje dag", ids.Leila);
  const again = { ...change, seen: "Vi frågar köket varje dag", after: "Vi frågar köket varje dag" };
  const both = await Promise.all([save("Leila", { changes: [again] }), save("Leila", { changes: [again] })]);
  expect(both.filter((r) => r.ok)).toHaveLength(1);
  expect(await prisma.rethink.count({ where: { projectId: project.id } })).toBe(2);
});

test("another account, or a project opened since, saves nothing", async () => {
  expect(await save("Leila", { me: ids.Amir })).toEqual({ ok: false, error: "account" });
  expect(await save("Leila", { open: false })).toEqual({ ok: false, error: "opened" });
  expect((await canvas()).solution).toBe(OLD);
});

test("outside the team only what was written in the open is read", async () => {
  idOf(await save("Leila"));
  expect(await loadRethinks(project, null, readerFor(false, null))).toEqual([]);
  expect(await loadRethinks(project, null, readerFor(false, new Date(Date.now() + 60_000)))).toEqual([]);
  const [r] = await loadRethinks(project, null, readerFor(false, new Date(Date.now() - 60_000)));
  expect(r).toMatchObject({ mine: false, readers: [], learned: "Lunchen är för tidig" });
});

test("the database refuses a reader who gets paid, and tokens without a place", async () => {
  const id = idOf(await save("Leila"));
  await expect(prisma.rethink.update({ where: { id }, data: { readById: ids.Amir } })).rejects.toThrow();
  await expect(prisma.rethink.update({ where: { id }, data: { payKey: null } })).rejects.toThrow();
});
