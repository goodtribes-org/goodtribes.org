// Real-Postgres coverage for #1028 (lib/provenStart.ts): a private project
// with the example's five tasks and a wiki page, within the draft limit.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/meili", () => ({ indexDocuments: jest.fn(), deleteDocument: jest.fn() }));

import { STEWARD } from "@/lib/aiAgents";
import { DraftLimitError } from "@/lib/projectVisibility";
import { provenExample } from "@/lib/provenExamples";
import { provenAccess, startFromExample } from "@/lib/provenStart";
import { CLEARED_EXAMPLES } from "@/lib/provenOpen";

const s = `${process.pid}-proven`;

it("starts a private project, and stops at the draft limit", async () => {
  const user = await prisma.user.create({ data: { email: `${s}@test.goodtribes.org`, name: "Ali" } });
  const admin = await prisma.user.create({ data: { email: `${s}-a@test.goodtribes.org`, siteRole: "ADMIN" } });
  const x = provenExample("lekgator")!;
  try {
    const p = await startFromExample(x, { ownerId: user.id, place: `<b>Hässelby</b> ${s}`, locale: "sv" });
    expect(p).toMatchObject({ publishedAt: null, ownerId: user.id, aiMode: null });
    const cards = await prisma.kanbanCard.findMany({ where: { projectSlug: p.slug }, orderBy: { order: "asc" }, include: { createdBy: true } });
    expect(cards.map((c) => c.title)).toEqual(x.tasks.map((t) => t.title.sv));
    for (const c of cards) expect(c).toMatchObject({ column: "TODO", phase: "IDEA", assigneeId: null, openToPublic: false, createdBy: { email: STEWARD.email } });
    const [wiki] = await prisma.wikiPage.findMany({ where: { projectSlug: p.slug } });
    expect(wiki.content).toContain("Playing Out");
    expect(p.description).not.toContain("<b>");
    expect(await prisma.tokenLedger.count({ where: { projectSlug: p.slug } })).toBe(0);

    await startFromExample(x, { ownerId: user.id, place: `B ${s}`, locale: "en" });
    await startFromExample(x, { ownerId: user.id, place: `C ${s}`, locale: "en" });
    await expect(startFromExample(x, { ownerId: user.id, place: `D ${s}`, locale: "en" })).rejects.toBeInstanceOf(DraftLimitError);

    expect((await provenAccess(admin.id)).sees("lekgator")).toBe(true);
    for (const id of [null, user.id]) expect((await provenAccess(id)).sees("lekgator")).toBe(CLEARED_EXAMPLES.includes("lekgator"));
  } finally {
    await prisma.project.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, admin.id] } } });
  }
});
