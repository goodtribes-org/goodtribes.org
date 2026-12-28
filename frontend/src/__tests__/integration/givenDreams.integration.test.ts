// Real-Postgres coverage for the dreams given away without a name (lib/givenDreams.ts).
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/meili", () => ({ indexDocuments: jest.fn(), deleteDocument: jest.fn() }));

import { hideTarget } from "@/lib/contentModeration";
import { addThought, correctGivenDream, decideGivenDream, giveAwayDream, listAllDreams, loadGivenDream, sameDream, startFromGivenDream } from "@/lib/givenDreams";

const s = `${process.pid}-given`;
const text = `Att alla i kvarteret ${s} får äta tillsammans`;
const row = () => prisma.givenDream.findFirstOrThrow({ where: { text: { contains: s } } });

it("is read first, shown without a name, and can become several projects", async () => {
  const [admin, ali, bo] = await Promise.all(["admin", "ali", "bo"].map((n) => prisma.user.create({ data: { email: `${n}-${s}@test.goodtribes.org`, name: n, siteRole: n === "admin" ? "ADMIN" : "USER" } })));
  try {
    expect(await giveAwayDream("  ", "sv")).toBe("empty");
    expect(await giveAwayDream("Jag vill inte leva längre", "sv")).toBe("crisis");
    expect(await giveAwayDream(`${text}, säger Karin`, "sv")).toBe("given");
    let d = await row();
    expect(d).toMatchObject({ status: "WAITING", reviewedById: null, original: null });

    // Nobody sees it, writes on it or starts anything before it's been read.
    expect(await loadGivenDream(d.id)).toBeNull();
    expect((await listAllDreams({ q: s, skip: 0, take: 16 })).total).toBe(0);
    expect(await addThought(d.id, ali, "Hej")).toBeNull();
    expect(await startFromGivenDream(d.id, ali.id)).toBeNull();

    // Correcting keeps what was written; a decision holds only for the words that were read.
    expect(await correctGivenDream(d.id, d.text, text)).toBe(true);
    expect(await decideGivenDream(d.id, admin.id, { text: d.text, status: "WAITING" }, { status: "SHOWN" })).toBe(false);
    expect(await decideGivenDream(d.id, admin.id, { text, status: "WAITING" }, { status: "SHOWN" })).toBe(true);
    expect(await correctGivenDream(d.id, text, "Något helt annat")).toBe(false);
    d = await row();
    expect(d).toMatchObject({ text, original: `${text}, säger Karin`, status: "SHOWN", reviewedById: admin.id });
    expect(JSON.stringify(await loadGivenDream(d.id))).not.toContain("Karin");
    expect((await listAllDreams({ q: s, skip: 0, take: 16 })).dreams).toMatchObject([{ kind: "given", dream: { id: d.id } }]);
    expect((await listAllDreams({ q: s, sdg: 2, skip: 0, take: 16 })).total).toBe(0);

    // Two people each start their own, private until they show it themselves.
    const a = (await startFromGivenDream(d.id, ali.id))!;
    const b = (await startFromGivenDream(d.id, bo.id))!;
    expect(a.slug).not.toBe(b.slug);
    expect(await prisma.project.count({ where: { givenDreamId: d.id, publishedAt: null } })).toBe(2);
    expect((await loadGivenDream(d.id))!.projects).toEqual([]);
    expect((await listAllDreams({ q: s, seeksDriver: true, skip: 0, take: 16 })).dreams.some((x) => x.dream.id === d.id)).toBe(true);
    await prisma.project.update({ where: { id: a.id }, data: { publishedAt: new Date() } });
    expect((await loadGivenDream(d.id))!.projects).toMatchObject([{ slug: a.slug, people: 1 }]);
    expect((await listAllDreams({ q: s, seeksDriver: true, skip: 0, take: 16 })).dreams.some((x) => x.dream.id === d.id)).toBe(false);
    expect((await sameDream(b.id))!.projects.map((p) => p.slug)).toEqual([a.slug]);
    expect((await sameDream(a.id))!.projects).toEqual([]);

    // The one who shows a project of the dream hears about a thought; the author doesn't.
    const thought = (await addThought(d.id, bo, "Församlingshemmet har kök"))!;
    expect(await prisma.notification.count({ where: { type: "given_dream_thought", userId: { in: [ali.id, bo.id] } } })).toBe(1);
    await hideTarget("GivenDreamThought", thought, { hiddenById: admin.id, hiddenReason: "ADMIN_ACTION" });
    expect((await loadGivenDream(d.id))!.thoughts).toEqual([]);

    // Taken out of sight again, the projects stay.
    expect(await decideGivenDream(d.id, admin.id, { text, status: "SHOWN" }, { status: "WAITING" })).toBe(true);
    expect(await loadGivenDream(d.id)).toBeNull();
    expect(await sameDream(a.id)).toBeNull();
    expect(await prisma.project.count({ where: { givenDreamId: d.id } })).toBe(2);
  } finally {
    await prisma.project.deleteMany({ where: { ownerId: { in: [ali.id, bo.id] } } });
    await prisma.givenDream.deleteMany({ where: { text: { contains: s } } });
    await prisma.user.deleteMany({ where: { id: { in: [admin.id, ali.id, bo.id] } } });
  }
});
