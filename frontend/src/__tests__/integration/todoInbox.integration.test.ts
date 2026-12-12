// En Att göra (steg B, #687): a lead's Att göra holds the rest of the project
// inbox as one row per project; a plain member doesn't get it.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));

import { getYourTribe } from "@/lib/yourTribe";

const s = `${process.pid}-todo-inbox`;

describe("Att göra with the project inbox (integration)", () => {
  const ids: Record<string, string> = {};
  let slug = "";

  beforeAll(async () => {
    for (const k of ["lead", "member", "helper"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
    slug = `inkorg-${s}`;
    const p = await prisma.project.create({ data: { slug, title: "Inkorgsprojekt", ownerId: ids.lead, tags: [], sdgGoals: [], publishedAt: new Date() } });
    ids.project = p.id;
    await prisma.projectMember.createMany({ data: [{ projectId: p.id, userId: ids.lead, role: "FOUNDER" }, { projectId: p.id, userId: ids.member, role: "MEMBER" }] });
    const card = await prisma.kanbanCard.create({ data: { projectSlug: slug, title: "Första uppgiften", column: "TODO", openToPublic: true, createdById: ids.lead } });
    await prisma.taskOffer.create({ data: { cardId: card.id, userId: ids.helper, message: "Jag kan!" } });
  });

  afterAll(async () => {
    await prisma.taskOffer.deleteMany({ where: { card: { projectSlug: slug } } });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: slug } });
    await prisma.project.deleteMany({ where: { id: ids.project } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.lead, ids.member, ids.helper] } } });
  });

  it("shows the lead one inbox row for the project, and the member none", async () => {
    const lead = await getYourTribe(ids.lead, Date.now(), { lastEvents: false });
    expect(lead.todos.filter((t) => t.kind === "inbox")).toEqual([
      { kind: "inbox", id: `inbox-${ids.project}`, project: "Inkorgsprojekt", href: `/projects/${slug}/inkorg`, count: 1 },
    ]);
    const member = await getYourTribe(ids.member, Date.now(), { lastEvents: false });
    expect(member.todos.some((t) => t.kind === "inbox")).toBe(false);
  });
});
