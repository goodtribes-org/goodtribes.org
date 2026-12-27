// Real-Postgres coverage for #1032 (lib/borrowStart.ts): a private project
// with the idea's tasks and a wiki page, within the draft limit.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/meili", () => ({ indexDocuments: jest.fn(), deleteDocument: jest.fn() }));

import { STEWARD } from "@/lib/aiAgents";
import { DraftLimitError } from "@/lib/projectVisibility";
import { borrowIdea } from "@/lib/borrowIdeas";
import { borrowAccess, startFromIdea } from "@/lib/borrowStart";
import { CLEARED_IDEAS } from "@/lib/borrowOpen";

const s = `${process.pid}-borrow`;

it("starts a private project, and stops at the draft limit", async () => {
  const user = await prisma.user.create({ data: { email: `${s}@test.goodtribes.org`, name: "Ali" } });
  const admin = await prisma.user.create({ data: { email: `${s}-a@test.goodtribes.org`, siteRole: "ADMIN" } });
  const x = borrowIdea("lekgator")!;
  try {
    const p = await startFromIdea(x, { ownerId: user.id, locale: "sv", start: { way: "same", place: `<b>Hässelby</b> ${s}` } });
    expect(p).toMatchObject({ publishedAt: null, ownerId: user.id, aiMode: null });
    const cards = await prisma.kanbanCard.findMany({ where: { projectSlug: p.slug }, orderBy: { order: "asc" }, include: { createdBy: true } });
    expect(cards.map((c) => c.title)).toEqual(x.tasks.map((t) => t.title.sv));
    for (const c of cards) expect(c).toMatchObject({ column: "TODO", phase: "IDEA", assigneeId: null, openToPublic: false, createdBy: { email: STEWARD.email } });
    const [wiki] = await prisma.wikiPage.findMany({ where: { projectSlug: p.slug } });
    expect(wiki.content).toContain("Playing Out");
    expect(p.description).not.toContain("<b>");
    expect(await prisma.tokenLedger.count({ where: { projectSlug: p.slug } })).toBe(0);

    // Something of one's own, which still says what it builds on.
    const own = await startFromIdea(borrowIdea("radda-maten")!, { ownerId: user.id, locale: "sv", start: { way: "own", name: `Skolmaten ${s}`, change: "Skolköket <b>säljer</b> matlådor" } });
    expect(own).toMatchObject({ title: `Skolmaten ${s}`, publishedAt: null });
    expect(own.description).toContain("Bygger på Too Good To Go");
    expect(own.description).not.toContain("<b>");
    expect(await prisma.kanbanCard.count({ where: { projectSlug: own.slug } })).toBe(3);
    await startFromIdea(x, { ownerId: user.id, locale: "en", start: { way: "same", place: `C ${s}` } });
    await expect(startFromIdea(x, { ownerId: user.id, locale: "en", start: { way: "same", place: `D ${s}` } })).rejects.toBeInstanceOf(DraftLimitError);

    expect((await borrowAccess(admin.id)).sees("lekgator")).toBe(true);
    for (const id of [null, user.id]) expect((await borrowAccess(id)).sees("lekgator")).toBe(CLEARED_IDEAS.includes("lekgator"));
  } finally {
    await prisma.project.deleteMany({ where: { ownerId: user.id } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, admin.id] } } });
  }
});
