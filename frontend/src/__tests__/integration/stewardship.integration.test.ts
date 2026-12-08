// Steg 17 (#565): every transfer, removal, restore, deletion and abandon is
// logged with who, from, to and why; a lead can't pass a project to a
// stranger, a site admin needs a reason, and the old owner is told.
import { prisma } from "@/lib/prisma";

const mockSession = { user: { id: "" } };
jest.mock("../../auth", () => ({ auth: async () => mockSession }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn(), unstable_cache: (f: unknown) => f }));

import { markProjectAbandoned, transferOwnership } from "@/app/[locale]/projects/[slug]/ownership-actions";
import { restoreProject, takeProjectAway } from "@/lib/projectRemoval";
import { getStewardshipHistory } from "@/lib/stewardship";

const s = `${process.pid}-steward`;

describe("stewardship log (integration)", () => {
  const ids: Record<string, string> = {};
  const slugs: string[] = [];

  beforeAll(async () => {
    for (const [k, extra] of [["anna", {}], ["sara", {}], ["olle", {}], ["admin", { siteRole: "ADMIN" as const }]] as const) {
      const u = await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k[0].toUpperCase() + k.slice(1), ...extra } });
      ids[k] = u.id;
    }
  });

  afterAll(async () => {
    const all = Object.values(ids);
    await prisma.projectStewardshipEvent.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.notification.deleteMany({ where: { userId: { in: all } } });
    await prisma.project.deleteMany({ where: { slug: { in: slugs } } });
    await prisma.user.deleteMany({ where: { id: { in: all } } });
  });

  async function project(name: string, published = true) {
    const slug = `${name}-${s}`;
    slugs.push(slug);
    const p = await prisma.project.create({ data: { slug, title: name, ownerId: ids.anna, tags: [], sdgGoals: [], publishedAt: published ? new Date() : null } });
    await prisma.projectMember.createMany({ data: [{ projectId: p.id, userId: ids.anna, role: "FOUNDER" }, { projectId: p.id, userId: ids.sara, role: "MEMBER" }] });
    return p;
  }

  it("logs a lead's transfer to a member, refuses a stranger and tells the old owner", async () => {
    const p = await project("overlat");
    mockSession.user.id = ids.anna;
    expect(await transferOwnership(p.slug, ids.olle)).toEqual({ error: "not_member" });
    expect(await transferOwnership(p.slug, ids.sara)).toEqual({ ok: true });
    expect((await prisma.project.findUniqueOrThrow({ where: { id: p.id } })).ownerId).toBe(ids.sara);

    // A site admin passes it on to Olle, who isn't a member: only with a reason.
    mockSession.user.id = ids.admin;
    expect(await transferOwnership(p.slug, ids.olle)).toEqual({ error: "reason_required" });
    expect(await transferOwnership(p.slug, ids.olle, "Sara har lämnat GoodTribes")).toEqual({ ok: true });

    const history = await getStewardshipHistory(p.id);
    expect(history.map((h) => [h.kind, h.actor, h.from, h.to, h.byAdmin, h.reason])).toEqual([
      ["TRANSFERRED", "Admin", "Sara", "Olle", true, "Sara har lämnat GoodTribes"],
      ["TRANSFERRED", "Anna", "Anna", "Sara", false, null],
    ]);
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.notification.count({ where: { userId: ids.sara, type: "ownership_transferred_away" } })).toBe(1);
  });

  it("logs abandon, removal, restore and a deletion that outlives the project", async () => {
    const p = await project("historik");
    mockSession.user.id = ids.anna;
    await markProjectAbandoned(p.slug);
    await takeProjectAway({ slug: p.slug, userId: ids.anna, byAdmin: false });
    await restoreProject(p.slug, ids.anna);
    expect((await getStewardshipHistory(p.id)).map((h) => h.kind)).toEqual(["RESTORED", "REMOVED", "ABANDONED"]);

    const lone = await prisma.project.create({ data: { slug: `ensam-${s}`, title: "Ensam", ownerId: ids.anna, tags: [], sdgGoals: [] } });
    slugs.push(lone.slug);
    await prisma.projectMember.create({ data: { projectId: lone.id, userId: ids.anna, role: "FOUNDER" } });
    expect(await takeProjectAway({ slug: lone.slug, userId: ids.anna, byAdmin: false })).toEqual({ ok: true, outcome: "deleted" });
    const row = await prisma.projectStewardshipEvent.findFirstOrThrow({ where: { projectId: lone.id } });
    expect([row.kind, row.projectTitle]).toEqual(["DELETED", "Ensam"]);
  });
});
