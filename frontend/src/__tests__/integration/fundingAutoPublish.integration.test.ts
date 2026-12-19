// Beslut 10 (#681): imported funding calls are filled in by AI and published
// automatically when complete. The AI call itself is replaced here; the
// rest (flag, choice of drafts, publishing, the steward as publisher) runs
// against a real Postgres.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/fundingCalls/matching", () => ({ enqueueCallPublishedMatch: jest.fn() }));
const suggest = jest.fn();
jest.mock("../../lib/fundingCalls/analyze", () => ({ suggestCallFields: (...a: unknown[]) => suggest(...a) }));

import { autoPublishImportedCalls } from "@/lib/fundingCalls/autoPublish";
import { getStewardUser } from "@/lib/aiAgents";

const s = `${process.pid}-autopub`;
const future = new Date(Date.now() + 30 * 86_400_000);

describe("automatic publishing of imported funding calls (integration)", () => {
  let sourceId = "";
  let responsibleId = "";
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const steward = await getStewardUser();
    sourceId = (await prisma.fundingSource.create({ data: { name: `Källa ${s}`, createdById: steward.id } })).id;
    const base = { fundingSourceId: sourceId, url: "https://example.org/u", deadline: future };
    ids.complete = (await prisma.fundingCall.create({ data: { ...base, externalId: `${s}-1`, title: `Komplett ${s}` } })).id;
    ids.noLink = (await prisma.fundingCall.create({ data: { ...base, externalId: `${s}-2`, title: `Utan länk ${s}`, url: null } })).id;
    ids.unpublished = (await prisma.fundingCall.create({ data: { ...base, externalId: `${s}-3`, title: `Avpublicerad ${s}`, publishedAt: new Date() } })).id;
    ids.closed = (await prisma.fundingCall.create({ data: { ...base, externalId: `${s}-4`, title: `Stängd ${s}`, deadline: new Date(Date.now() - 86_400_000) } })).id;
    // Created by hand in admin (no externalId): never published automatically.
    ids.manual = (await prisma.fundingCall.create({ data: { ...base, title: `Manuell ${s}` } })).id;
    // The fake AI writes a summary, as the real one would.
    suggest.mockImplementation(async (id: string) => {
      await prisma.fundingCall.update({ where: { id }, data: { summary: "Sammanfattning.", aiSuggestedAt: new Date() } });
      return { ok: true, filled: 1 };
    });
  });

  afterAll(async () => {
    await prisma.fundingCall.deleteMany({ where: { fundingSourceId: sourceId } });
    await prisma.fundingSource.delete({ where: { id: sourceId } });
    await prisma.featureFlag.deleteMany({ where: { key: "funding-calls-autopublish" } });
    if (responsibleId) {
      await prisma.outboxEvent.deleteMany({ where: { type: "notification.create", payload: { path: ["userId"], equals: responsibleId } } });
      await prisma.notification.deleteMany({ where: { userId: responsibleId } });
      await prisma.user.delete({ where: { id: responsibleId } });
    }
  });

  it("does nothing while the flag is off", async () => {
    await prisma.featureFlag.deleteMany({ where: { key: "funding-calls-autopublish" } });
    expect(await autoPublishImportedCalls()).toEqual({ tried: 0, published: 0, left: 0 });
    expect(suggest).not.toHaveBeenCalled();
  });

  it("publishes nothing without a responsible person (P1-3)", async () => {
    const steward = await getStewardUser();
    // Switched on by an agent account: nobody answers for it.
    await prisma.featureFlag.create({ data: { key: "funding-calls-autopublish", state: "ON", updatedById: steward.id } });
    expect(await autoPublishImportedCalls()).toMatchObject({ published: 0, stopped: "no_responsible" });
    expect(suggest).not.toHaveBeenCalled();
    await prisma.featureFlag.delete({ where: { key: "funding-calls-autopublish" } });
  });

  it("publishes complete drafts as the steward, tells the responsible person, leaves the rest, and never touches unpublished or closed ones", async () => {
    const steward = await getStewardUser();
    const person = await prisma.user.create({ data: { email: `ansvarig-${s}@example.org`, name: "Ansvarig Person" } });
    responsibleId = person.id;
    await prisma.featureFlag.create({ data: { key: "funding-calls-autopublish", state: "ON", updatedById: person.id } });
    const r = await autoPublishImportedCalls();
    const complete = await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.complete } });
    expect(complete).toMatchObject({ status: "PUBLISHED", publishedById: steward.id });
    expect(complete.slug).toBeTruthy();
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.noLink } })).toMatchObject({ status: "DRAFT", summary: "Sammanfattning." });
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.unpublished } })).toMatchObject({ status: "DRAFT", summary: null });
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.closed } })).toMatchObject({ status: "DRAFT", summary: null });
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.manual } })).toMatchObject({ status: "DRAFT", summary: null });
    expect(r.published).toBeGreaterThanOrEqual(1);
    // The responsible person is told, with a link to the call (P1-3).
    const told = await prisma.outboxEvent.findMany({ where: { type: "notification.create" } });
    expect(told.some((e) => {
      const p = e.payload as { userId?: string; url?: string };
      return p.userId === person.id && p.url === `/site-admin/funding-calls/${ids.complete}`;
    })).toBe(true);
    // Tried once: a second run leaves the incomplete one alone.
    suggest.mockClear();
    await autoPublishImportedCalls();
    expect(suggest.mock.calls.map((c) => c[0])).not.toContain(ids.noLink);
  });
});
