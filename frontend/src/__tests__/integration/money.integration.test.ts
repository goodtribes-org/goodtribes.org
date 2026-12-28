import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { answerQuestion, approvePost, askAbout, correctPost, hasMoney, loadMoney, removeWaiting, sayWhatItLedTo, writePost } from "@/lib/money";

const tag = `money-${Date.now()}`;
const id = (n: string) => `${tag}-${n}`;
let projectId: string;

beforeAll(async () => {
  // CI may build its database from the schema alone, which has no triggers.
  const sql = fs.readFileSync(path.join(process.cwd(), "prisma/migrations/20261228200000_money_pages/migration.sql"), "utf8");
  await prisma.$executeRawUnsafe(sql.slice(sql.indexOf("CREATE FUNCTION"), sql.indexOf("CREATE TRIGGER")).replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION"));
  await prisma.$executeRawUnsafe(sql.slice(sql.indexOf("CREATE TRIGGER")).replace("CREATE TRIGGER", "CREATE OR REPLACE TRIGGER"));
  for (const n of ["lead", "ann", "bo", "guest", "follower", "adm1", "adm2"]) await prisma.user.create({ data: { id: id(n), email: `${id(n)}@example.invalid`, name: n, ...(n.startsWith("adm") ? { siteRole: "ADMIN" as const } : {}) } });
  const p = await prisma.project.create({ data: { slug: tag, title: "Promenad", description: "d", ownerId: id("lead"), publishedAt: new Date(), sdgGoals: [], tags: [] } });
  projectId = p.id;
  await prisma.projectMember.createMany({ data: [["lead", "FOUNDER"], ["ann", "MEMBER"], ["bo", "MEMBER"], ["follower", "FOLLOWER"]].map(([n, role]) => ({ projectId, userId: id(n), role: role as "MEMBER" })) });
});
afterAll(async () => {
  // Posted rows can't be removed, by design; the test database is thrown away.
  await prisma.$disconnect();
});

const out = { kind: "WORK", day: "2026-12-01", title: "Ersättning", why: "Promenader", kr: 300, payees: [] as unknown[] };
const seen = async (who: string | null) => (await loadMoney(projectId, who && id(who), "Någon")).rows;

describe("the money pages", () => {
  it("lets only the leads write, and shows money in at once", async () => {
    expect(await writePost(projectId, id("ann"), { ...out, kind: "IN" })).toEqual({ error: "not_allowed" });
    expect(await writePost(projectId, id("adm1"), { ...out, kind: "IN" })).toEqual({ error: "not_allowed" });
    expect(await hasMoney(projectId)).toBe(false);
    expect(await writePost(projectId, id("lead"), { ...out, kind: "IN", kr: 1000, title: "Bidrag" })).toMatchObject({ waiting: false });
    expect(await seen(null)).toHaveLength(1);
    expect(await hasMoney(projectId)).toBe(true);
  });

  it("waits for two who don't get the money, and never tells the names outside", async () => {
    const r = await writePost(projectId, id("lead"), { ...out, payees: [{ userId: id("bo"), amount: 300 }], gainsNothing: true });
    const post = "id" in r ? r.id : "";
    expect(await seen("guest")).toHaveLength(1);
    expect((await seen("ann")).find((x) => x.id === post)).toMatchObject({ waiting: true, mayApprove: true });
    expect((await seen("bo")).find((x) => x.id === post)).toMatchObject({ mayApprove: false });
    expect(await approvePost(post, id("bo"))).toBe("not_allowed");
    expect(await approvePost(post, id("follower"))).toBe("not_allowed");
    expect(await approvePost(post, id("adm1"))).toBe("not_allowed");
    expect(await approvePost(post, id("lead"))).toBe("waiting");
    expect(await approvePost(post, id("ann"))).toBe("posted");
    for (const who of [null, "guest", "follower", "adm1"]) {
      const row = (await seen(who)).find((x) => x.id === post);
      expect(row).toMatchObject({ amount: -300, toPeople: true, payees: null });
      expect(JSON.stringify(row)).not.toContain(id("bo"));
    }
    expect((await seen("ann")).find((x) => x.id === post)?.payees).toEqual([{ name: "bo", amount: 300 }]);
    expect(await prisma.notification.count({ where: { userId: id("bo"), type: "money_to_you" } })).toBe(1);
  });

  it("never changes or removes what is out, only corrects it, and the receiver can't approve that either", async () => {
    const post = (await prisma.moneyPost.findFirstOrThrow({ where: { projectId, kind: "WORK" } })).id;
    await expect(prisma.moneyPost.update({ where: { id: post }, data: { amount: -1 } })).rejects.toThrow();
    await expect(prisma.moneyPost.delete({ where: { id: post } })).rejects.toThrow();
    await expect(prisma.project.delete({ where: { id: projectId } })).rejects.toThrow();
    expect(await removeWaiting(post, id("lead"))).toBe(false);
    expect(await sayWhatItLedTo(post, id("lead"), "31 promenerar")).toBe(true);
    const fix = await correctPost(post, id("lead"), "Fel belopp", true);
    expect(await correctPost(post, id("lead"), "Igen", true)).toEqual({ error: "taken" });
    expect((await seen(null)).find((x) => x.id === post)?.fixedById).toBeNull();
    const fixId = "id" in fix ? fix.id : "";
    expect(await approvePost(fixId, id("bo"))).toBe("not_allowed");
    expect(await approvePost(fixId, id("ann"))).toBe("posted");
    expect((await loadMoney(projectId, null, "Någon")).totals).toMatchObject({ came: 1000, left: 1000 });
    expect((await seen(null)).find((x) => x.id === post)?.fixedById).toBe(fixId);
  });

  it("counts two people who approve at the same moment", async () => {
    const r = await writePost(projectId, id("lead"), { ...out, kind: "ACTIVITIES", kr: 50 });
    const post = "id" in r ? r.id : "";
    expect((await Promise.all([approvePost(post, id("ann")), approvePost(post, id("bo"))])).sort()).toEqual(["posted", "waiting"]);
  });

  it("lets anyone ask about what is out, and a lead answer once", async () => {
    const post = (await prisma.moneyPost.findFirstOrThrow({ where: { projectId, kind: "IN" } })).id;
    const waiting = await writePost(projectId, id("lead"), { ...out, kr: 10 });
    expect(await askAbout("id" in waiting ? waiting.id : "", { id: id("guest") }, "Vad är det här?")).toBeNull();
    const q = await askAbout(post, { id: id("guest"), name: "guest" }, "Vem gav?");
    expect(await answerQuestion(q!.id, id("ann"), "Kommunen")).toBe(false);
    expect(await answerQuestion(q!.id, id("lead"), "Kommunen")).toBe(true);
    expect(await answerQuestion(q!.id, id("lead"), "Någon annan")).toBe(false);
    expect((await seen(null)).find((x) => x.id === post)?.questions[0]).toMatchObject({ who: "guest", answer: { text: "Kommunen" } });
  });

  it("keeps the foundation's to the site admins", async () => {
    expect(await writePost(null, id("lead"), { ...out, kind: "RUNNING" })).toEqual({ error: "not_allowed" });
    const r = await writePost(null, id("adm1"), { ...out, kind: "RUNNING", title: tag, gainsNothing: true });
    const post = "id" in r ? r.id : "";
    expect((await loadMoney(null, null, "Någon")).rows.some((x) => x.id === post)).toBe(false);
    expect(await approvePost(post, id("adm2"))).toBe("posted");
    expect((await loadMoney(null, null, "Någon")).rows.some((x) => x.id === post)).toBe(true);
  });
});
