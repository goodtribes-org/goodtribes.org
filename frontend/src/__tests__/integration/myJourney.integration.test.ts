// Real-Postgres coverage for Min resa (lib/myJourney.ts): what others get to see.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/meili", () => ({ indexDocuments: jest.fn(), deleteDocument: jest.fn() }));

import { getMyJourney, getShownJourney, saveWords, setShown, setWish } from "@/lib/myJourney";

const s = `${process.pid}-resa`;

it("is private until the person shows a part, and only one's own", async () => {
  const [me, other] = await Promise.all(["me", "other"].map((n) => prisma.user.create({ data: { email: `${n}-${s}@test.goodtribes.org`, name: n, showProfile: true } })));
  const project = (n: string, publishedAt: Date | null, ownerId: string) => prisma.project.create({ data: { slug: `${n}-${s}`, title: n, ownerId, initiatorId: ownerId, publishedAt } });
  try {
    const open = await project("open", new Date(), other.id);
    const draft = await project("draft", null, me.id);
    await prisma.projectMember.create({ data: { projectId: open.id, userId: me.id, role: "MEMBER" } });
    const card = (assigneeId: string, projectSlug: string) => prisma.kanbanCard.create({ data: { title: "Laga datorn", projectSlug, column: "DONE", createdById: other.id, assigneeId } });
    const mine = await card(me.id, open.slug);
    const theirs = await card(other.id, open.slug);

    expect((await getMyJourney(me.id)).entries.map((e) => e.key).sort()).toEqual([`card:${mine.id}`, `joined:${open.id}`, `started:${draft.id}`].sort());
    expect(await getShownJourney(me.id)).toEqual([]);

    expect(await saveWords(me.id, "q:arg", "Att mat slängs", false)).toBe(true);
    expect(await saveWords(me.id, `card:${mine.id}`, "Jag trodde inte att jag kunde")).toBe(true);
    expect(await getShownJourney(me.id)).toEqual([]);

    // Not somebody else's task, not a private project, not a made-up key.
    expect(await saveWords(me.id, `card:${theirs.id}`, "x")).toBe(false);
    expect(await setShown(me.id, `started:${draft.id}`, true)).toBe(false);
    expect(await setShown(me.id, "q:hittepå", true)).toBe(false);

    expect(await setShown(me.id, `card:${mine.id}`, true)).toBe(true);
    expect(await setShown(me.id, "q:arg", true)).toBe(true);
    expect((await getShownJourney(me.id)).map((e) => e.words).sort()).toEqual(["Att mat slängs", "Jag trodde inte att jag kunde"]);

    // A project that goes back to private takes its part with it, and a closed page everything.
    await prisma.project.update({ where: { id: open.id }, data: { publishedAt: null } });
    expect((await getShownJourney(me.id)).map((e) => e.key)).toEqual(["q:arg"]);
    await prisma.user.update({ where: { id: me.id }, data: { showProfile: false } });
    expect(await getShownJourney(me.id)).toEqual([]);

    expect(await setWish(me.id, "LIVE")).toBe(true);
    expect(await setWish(me.id, "RICH")).toBe(false);
    expect(await saveWords(me.id, "q:arg", " ")).toBe(true);
    const after = await getMyJourney(me.id);
    expect(after.wish).toBe("LIVE");
    expect(after.entries.some((e) => "question" in e)).toBe(false);
  } finally {
    await prisma.project.deleteMany({ where: { ownerId: { in: [me.id, other.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [me.id, other.id] } } });
  }
});
