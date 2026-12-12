// #667: who takes over a released dream. The founder asks first; after a week
// without a question the token holders are asked in turn, most tokens first,
// a no or a week's silence moves on; when everyone has been asked the first
// who asked to take it over gets it. Against a real Postgres: the one-open-
// question index, the transfer and the ownership history.
import { prisma } from "@/lib/prisma";

const mockSession = { user: { id: "" } };
jest.mock("../../auth", () => ({ auth: async () => mockSession }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: (f: () => unknown) => void f() }));

import { advanceDreamHandover, answerHandoverAsk, founderAsk, getHandoverStatus } from "@/lib/dreamHandover";
import { getStewardshipHistory } from "@/lib/stewardship";

const s = `${process.pid}-handover`;
const DAY = 86_400_000;

describe("dream handover (integration)", () => {
  const ids: Record<string, string> = {};
  const slugs: string[] = [];

  beforeAll(async () => {
    // The one-open-question index lives only in the migration (Prisma can't
    // express a partial index). When CI falls back to `db push` (see
    // integration/README.md) it's missing, so make it here with the
    // migration's exact definition.
    await prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "DreamHandoverAsk_one_open_per_project" ON "DreamHandoverAsk"("projectId") WHERE "status" = 'OPEN'`,
    );
    for (const k of ["anna", "bo", "cia", "dan", "eva"]) {
      const u = await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k[0].toUpperCase() + k.slice(1) } });
      ids[k] = u.id;
    }
  });

  afterAll(async () => {
    const all = Object.values(ids);
    await prisma.projectStewardshipEvent.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.notification.deleteMany({ where: { userId: { in: all } } });
    await prisma.outboxEvent.deleteMany({ where: { OR: all.map((id) => ({ payload: { path: ["userId"], equals: id } })) } });
    await prisma.project.deleteMany({ where: { slug: { in: slugs } } });
    await prisma.user.deleteMany({ where: { id: { in: all } } });
  });

  // Anna owns it and released it `daysAgo` days ago. Bo has 30 tokens, Cia 20,
  // Anna herself 50 (never asked). Dan is a member without tokens.
  async function released(name: string, releasedAt: Date) {
    const slug = `${name}-${s}`;
    slugs.push(slug);
    const p = await prisma.project.create({
      data: { slug, title: name, ownerId: ids.anna, tags: [], sdgGoals: [], publishedAt: new Date(), abandonedAt: releasedAt },
    });
    await prisma.projectMember.createMany({
      data: [
        { projectId: p.id, userId: ids.anna, role: "FOUNDER" },
        { projectId: p.id, userId: ids.bo, role: "MEMBER" },
        { projectId: p.id, userId: ids.cia, role: "MEMBER" },
        { projectId: p.id, userId: ids.dan, role: "MEMBER" },
      ],
    });
    await prisma.tokenLedger.createMany({
      data: [
        { projectSlug: slug, userId: ids.anna, tokens: 50, reason: "test" },
        { projectSlug: slug, userId: ids.bo, tokens: 30, reason: "test" },
        { projectSlug: slug, userId: ids.cia, tokens: 20, reason: "test" },
      ],
    });
    return p;
  }

  it("waits a week for the founder, then asks in token order, and a yes transfers it", async () => {
    const t0 = new Date();
    const p = await released("tur", t0);

    expect(await advanceDreamHandover(p.id, new Date(t0.getTime() + 3 * DAY))).toMatchObject({ kind: "wait", reason: "founder" });
    expect(await prisma.dreamHandoverAsk.count({ where: { projectId: p.id } })).toBe(0);

    // A week later Bo (most tokens after the owner) is asked.
    const week = new Date(t0.getTime() + 7 * DAY + 1000);
    expect(await advanceDreamHandover(p.id, week)).toEqual({ kind: "ask", userId: ids.bo });
    // A second run while Bo's question is open asks nobody else.
    expect(await advanceDreamHandover(p.id, week)).toMatchObject({ kind: "wait", reason: "answer" });
    expect((await getHandoverStatus(p.id, week))?.open?.name).toBe("Bo");

    // Bo says no: Cia is asked at once.
    expect(await answerHandoverAsk(p.slug, ids.bo, false, week)).toEqual({ ok: true, accepted: false });
    const open = await prisma.dreamHandoverAsk.findFirst({ where: { projectId: p.id, status: "OPEN" } });
    expect(open?.userId).toBe(ids.cia);

    // Cia says yes: she owns it, the release is over and the history says why.
    expect(await answerHandoverAsk(p.slug, ids.cia, true, week)).toEqual({ ok: true, accepted: true });
    const after = await prisma.project.findUniqueOrThrow({ where: { id: p.id } });
    expect(after.ownerId).toBe(ids.cia);
    expect(after.abandonedAt).toBeNull();
    expect(await prisma.dreamHandoverAsk.count({ where: { projectId: p.id } })).toBe(0);
    const [last] = await getStewardshipHistory(p.id);
    expect([last.kind, last.from, last.to, last.reason]).toEqual(["TRANSFERRED", "Anna", "Cia", "Tackade ja som medskapare med flest tokens i tur"]);
  });

  it("lets the founder ask someone first; silence moves on; last, the first who asked gets it", async () => {
    const t0 = new Date();
    const p = await released("forst", t0);
    // Eva and then Bo ask to take it over.
    await prisma.projectOwnershipInterest.create({ data: { projectId: p.id, userId: ids.eva, createdAt: new Date(t0.getTime() - 2000) } });
    await prisma.projectOwnershipInterest.create({ data: { projectId: p.id, userId: ids.bo, createdAt: new Date(t0.getTime() - 1000) } });

    // Anna asks Dan (a member without tokens); a stranger can't be asked.
    expect(await founderAsk(p.slug, ids.bo, ids.dan, t0)).toEqual({ ok: false, error: "not_founder" });
    expect(await founderAsk(p.slug, ids.anna, ids.anna, t0)).toEqual({ ok: false, error: "self" });
    expect(await founderAsk(p.slug, ids.anna, ids.dan, t0)).toEqual({ ok: true });

    // Dan doesn't answer within a week: Bo is asked (the founder already asked, no waiting).
    const later = new Date(t0.getTime() + 7 * DAY + 1000);
    expect(await advanceDreamHandover(p.id, later)).toEqual({ kind: "ask", userId: ids.bo });
    expect(await answerHandoverAsk(p.slug, ids.dan, true, later)).toEqual({ ok: false, error: "no_question" });

    // Bo says no (and so withdraws his interest), Cia doesn't answer.
    expect(await answerHandoverAsk(p.slug, ids.bo, false, later)).toEqual({ ok: true, accepted: false });
    expect(await prisma.projectOwnershipInterest.count({ where: { projectId: p.id, userId: ids.bo } })).toBe(0);
    const twoWeeks = new Date(t0.getTime() + 15 * DAY);

    // Everyone with tokens has been asked: Eva, the first who asked, gets it.
    expect(await advanceDreamHandover(p.id, twoWeeks)).toEqual({ kind: "give", userId: ids.eva });
    const after = await prisma.project.findUniqueOrThrow({ where: { id: p.id } });
    expect(after.ownerId).toBe(ids.eva);
    const [last] = await getStewardshipHistory(p.id);
    expect([last.kind, last.actor, last.to]).toEqual(["TRANSFERRED", null, "Eva"]);
  });

  it("allows only one open question per project", async () => {
    const p = await released("en-i-taget", new Date());
    const expiresAt = new Date(Date.now() + 7 * DAY);
    await prisma.dreamHandoverAsk.create({ data: { projectId: p.id, userId: ids.bo, askedBy: "TOKENS", expiresAt } });
    await expect(prisma.dreamHandoverAsk.create({ data: { projectId: p.id, userId: ids.cia, askedBy: "TOKENS", expiresAt } })).rejects.toThrow();
  });
});
