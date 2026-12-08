// Steg 15 (#563): "ta bort" marks a project removed (hidden, restorable) and
// keeps its cards and token history; only a draft nobody else has worked in
// is deleted for real, and a site admin must give a reason.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn(), unstable_cache: (f: unknown) => f }));

import { restoreProject, takeProjectAway } from "@/lib/projectRemoval";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

const s = `${process.pid}-removal`;

describe("project removal (integration)", () => {
  let annaId = "";
  let saraId = "";
  let adminId = "";
  const created: string[] = [];
  const slugs: string[] = [];

  beforeAll(async () => {
    const anna = await prisma.user.create({ data: { email: `anna-${s}@test.goodtribes.org`, name: "Anna" } });
    const sara = await prisma.user.create({ data: { email: `sara-${s}@test.goodtribes.org`, name: "Sara" } });
    const admin = await prisma.user.create({ data: { email: `admin-${s}@test.goodtribes.org`, name: "Admin", siteRole: "ADMIN" } });
    annaId = anna.id;
    saraId = sara.id;
    adminId = admin.id;
    created.push(annaId, saraId, adminId);
  });

  afterAll(async () => {
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.kanbanCard.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.notification.deleteMany({ where: { userId: { in: created } } });
    await prisma.project.deleteMany({ where: { slug: { in: slugs } } });
    await prisma.user.deleteMany({ where: { id: { in: created } } });
  });

  async function project(name: string, opts: { published?: boolean; sara?: boolean } = {}) {
    const slug = `${name}-${s}`;
    slugs.push(slug);
    const p = await prisma.project.create({
      data: { slug, title: name, ownerId: annaId, tags: [], sdgGoals: [], publishedAt: opts.published ? new Date() : null },
    });
    await prisma.projectMember.create({ data: { projectId: p.id, userId: annaId, role: "FOUNDER" } });
    if (opts.sara) await prisma.projectMember.create({ data: { projectId: p.id, userId: saraId, role: "MEMBER" } });
    return p;
  }

  it("deletes a draft only the owner has worked in", async () => {
    const p = await project("ensamt");
    const res = await takeProjectAway({ slug: p.slug, userId: annaId, byAdmin: false });
    expect(res).toEqual({ ok: true, outcome: "deleted" });
    expect(await prisma.project.findUnique({ where: { id: p.id } })).toBeNull();
  });

  it("removes a shared project, keeps its work, hides it publicly and restores it", async () => {
    const p = await project("delat", { published: true, sara: true });
    const card = await prisma.kanbanCard.create({ data: { projectSlug: p.slug, title: "Kort", column: "DONE", order: 0, createdById: saraId } });
    await prisma.tokenLedger.create({ data: { userId: saraId, projectSlug: p.slug, kanbanCardId: card.id, tokens: 10, reason: "Uppgift klar" } });

    // Sara is a member, not the owner or a founder: she may not.
    expect(await takeProjectAway({ slug: p.slug, userId: saraId, byAdmin: false })).toEqual({ error: "not_allowed" });

    expect(await takeProjectAway({ slug: p.slug, userId: annaId, byAdmin: false })).toEqual({ ok: true, outcome: "removed" });
    const after = await prisma.project.findUniqueOrThrow({ where: { id: p.id } });
    expect(after.removedAt).not.toBeNull();
    expect(after.removedById).toBe(annaId);
    expect(await prisma.kanbanCard.count({ where: { projectSlug: p.slug } })).toBe(1);
    expect(await prisma.tokenLedger.count({ where: { projectSlug: p.slug } })).toBe(1);
    expect(await prisma.project.count({ where: { id: p.id, ...PUBLIC_PROJECT_WHERE } })).toBe(0);
    // Sara hears about it; Anna, who did it, doesn't.
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.notification.count({ where: { userId: saraId, type: "project_removed" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: annaId, type: "project_removed" } })).toBe(0);

    expect(await restoreProject(p.slug, saraId)).toEqual({ error: "not_allowed" });
    expect(await restoreProject(p.slug, annaId)).toEqual({ ok: true });
    expect(await prisma.project.count({ where: { id: p.id, ...PUBLIC_PROJECT_WHERE } })).toBe(1);
  });

  it("a site admin needs a reason and never deletes, even a lone draft", async () => {
    const p = await project("admin");
    expect(await takeProjectAway({ slug: p.slug, userId: adminId, byAdmin: true, reason: "  " })).toEqual({ error: "reason_required" });
    expect(await takeProjectAway({ slug: p.slug, userId: annaId, byAdmin: true, reason: "spam" })).toEqual({ error: "not_allowed" });
    expect(await takeProjectAway({ slug: p.slug, userId: adminId, byAdmin: true, reason: "Bryter mot reglerna" })).toEqual({ ok: true, outcome: "removed" });
    expect((await prisma.project.findUniqueOrThrow({ where: { id: p.id } })).removedReason).toBe("Bryter mot reglerna");
    expect(await restoreProject(p.slug, adminId)).toEqual({ ok: true });
  });
});
