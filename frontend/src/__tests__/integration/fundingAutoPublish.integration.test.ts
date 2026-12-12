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
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const steward = await getStewardUser();
    sourceId = (await prisma.fundingSource.create({ data: { name: `Källa ${s}`, createdById: steward.id } })).id;
    const base = { fundingSourceId: sourceId, url: "https://example.org/u", deadline: future };
    ids.complete = (await prisma.fundingCall.create({ data: { ...base, title: `Komplett ${s}` } })).id;
    ids.noLink = (await prisma.fundingCall.create({ data: { ...base, title: `Utan länk ${s}`, url: null } })).id;
    ids.unpublished = (await prisma.fundingCall.create({ data: { ...base, title: `Avpublicerad ${s}`, publishedAt: new Date() } })).id;
    ids.closed = (await prisma.fundingCall.create({ data: { ...base, title: `Stängd ${s}`, deadline: new Date(Date.now() - 86_400_000) } })).id;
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
  });

  it("does nothing while the flag is off", async () => {
    await prisma.featureFlag.deleteMany({ where: { key: "funding-calls-autopublish" } });
    expect(await autoPublishImportedCalls()).toEqual({ tried: 0, published: 0, left: 0 });
    expect(suggest).not.toHaveBeenCalled();
  });

  it("publishes complete drafts as the steward, leaves the rest, and never touches unpublished or closed ones", async () => {
    const steward = await getStewardUser();
    await prisma.featureFlag.create({ data: { key: "funding-calls-autopublish", state: "ON", updatedById: steward.id } });
    const r = await autoPublishImportedCalls();
    const complete = await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.complete } });
    expect(complete).toMatchObject({ status: "PUBLISHED", publishedById: steward.id });
    expect(complete.slug).toBeTruthy();
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.noLink } })).toMatchObject({ status: "DRAFT", summary: "Sammanfattning." });
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.unpublished } })).toMatchObject({ status: "DRAFT", summary: null });
    expect(await prisma.fundingCall.findUniqueOrThrow({ where: { id: ids.closed } })).toMatchObject({ status: "DRAFT", summary: null });
    expect(r.published).toBeGreaterThanOrEqual(1);
    // Tried once: a second run leaves the incomplete one alone.
    suggest.mockClear();
    await autoPublishImportedCalls();
    expect(suggest.mock.calls.map((c) => c[0])).not.toContain(ids.noLink);
  });
});
