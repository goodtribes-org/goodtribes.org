// Steg 16 (#569): deleting an account passes owned projects on (most tokens
// first), deletes a lone draft, lets a lone public project look for a new
// owner, wipes the person's data and keeps their token rows; the database
// refuses to delete a user who still owns a project.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn(), revalidatePath: jest.fn(), unstable_cache: (f: unknown) => f }));

import { deleteAccountFor } from "@/lib/accountDeletion";
import { deletedEmail } from "@/lib/accountDeletionRules";

const s = `${process.pid}-accdel`;

describe("account deletion (integration)", () => {
  const ids: Record<string, string> = {};
  const slugs: string[] = [];

  beforeAll(async () => {
    for (const k of ["anna", "sara", "olle"]) {
      const u = await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k, bio: "Om mig", showProfile: true } });
      ids[k] = u.id;
    }
  });

  afterAll(async () => {
    await prisma.projectStewardshipEvent.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.tokenLedger.deleteMany({ where: { projectSlug: { in: slugs } } });
    await prisma.notification.deleteMany({ where: { userId: { in: Object.values(ids) } } });
    await prisma.project.deleteMany({ where: { slug: { in: slugs } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
  });

  async function project(name: string, opts: { published: boolean; members?: string[] }) {
    const slug = `${name}-${s}`;
    slugs.push(slug);
    const p = await prisma.project.create({ data: { slug, title: name, ownerId: ids.anna, initiatorId: ids.anna, tags: [], sdgGoals: [], publishedAt: opts.published ? new Date() : null } });
    await prisma.projectMember.create({ data: { projectId: p.id, userId: ids.anna, role: "FOUNDER" } });
    for (const m of opts.members ?? []) await prisma.projectMember.create({ data: { projectId: p.id, userId: ids[m], role: "MEMBER" } });
    return p;
  }

  it("refuses a direct delete of a user who owns a project", async () => {
    await project("spärr", { published: true });
    await expect(prisma.user.delete({ where: { id: ids.anna } })).rejects.toThrow();
  });

  it("passes projects on, deletes a lone draft, abandons a lone public one and wipes the person", async () => {
    const shared = await project("delat", { published: true, members: ["sara", "olle"] });
    // Olle has contributed more: he takes over, not Sara who joined first.
    await prisma.tokenLedger.create({ data: { userId: ids.olle, projectSlug: shared.slug, tokens: 20, reason: "Uppgift klar" } });
    await prisma.tokenLedger.create({ data: { userId: ids.anna, projectSlug: shared.slug, tokens: 50, reason: "Uppgift klar" } });
    const lone = await project("utkast", { published: false });
    const res = await deleteAccountFor(ids.anna);

    // "spärr" from the first test is lone and public too.
    expect(res).toEqual({ transferred: 1, deleted: 1, abandoned: 1 });
    const after = await prisma.project.findUniqueOrThrow({ where: { id: shared.id } });
    expect(after.ownerId).toBe(ids.olle);
    expect(after.initiatorId).toBe(ids.anna);
    expect(await prisma.project.findUnique({ where: { id: lone.id } })).toBeNull();
    const sparr = await prisma.project.findUniqueOrThrow({ where: { slug: `spärr-${s}` } });
    expect(sparr.abandonedAt).not.toBeNull();

    const anna = await prisma.user.findUniqueOrThrow({ where: { id: ids.anna } });
    expect([anna.name, anna.email, anna.bio, anna.showProfile]).toEqual(["Raderat konto", deletedEmail(ids.anna), null, false]);
    expect(anna.deletedAt).not.toBeNull();
    expect(await prisma.projectMember.count({ where: { userId: ids.anna } })).toBe(0);
    // Her contribution stays, so the project's history and shares hold.
    expect(await prisma.tokenLedger.count({ where: { userId: ids.anna, projectSlug: shared.slug } })).toBe(1);
    const log = await prisma.projectStewardshipEvent.findMany({ where: { projectSlug: { in: slugs } }, select: { kind: true } });
    expect(log.map((l) => l.kind).sort()).toEqual(["ABANDONED", "DELETED", "TRANSFERRED"]);
  });
});
