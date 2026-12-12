// Beslut 8 (målbilden): Drömguiden's open micro task. A project made with
// microTask gets one first task open to anyone, 15 minutes, in the Dröm
// phase; without it, none.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("../../lib/meili", () => ({ indexDocuments: jest.fn(), deleteDocument: jest.fn() }));

import { createProjectRecord } from "@/lib/createProject";

const s = `${process.pid}-micro-task`;

describe("the open micro task", () => {
  it("is opened when the founder keeps it, and not otherwise", async () => {
    const founder = await prisma.user.create({ data: { email: `founder-${s}@test.goodtribes.org`, name: "Founder" } });
    const ids: string[] = [];
    try {
      const withTask = await createProjectRecord({ title: `Med uppgift ${s}`, ownerId: founder.id, contentLocale: "sv", microTask: true, publish: true });
      const without = await createProjectRecord({ title: `Utan uppgift ${s}`, ownerId: founder.id, contentLocale: "sv", publish: true });
      ids.push(withTask.id, without.id);

      const open = await prisma.kanbanCard.findMany({ where: { projectSlug: withTask.slug, openToPublic: true } });
      expect(open).toHaveLength(1);
      expect(open[0]).toMatchObject({ title: "Läs drömmen och säg vad du tycker", column: "TODO", phase: "IDEA", firstTaskTime: "MIN15", createdById: founder.id, assigneeId: null });
      expect(await prisma.kanbanCard.count({ where: { projectSlug: without.slug, openToPublic: true } })).toBe(0);
    } finally {
      const projects = await prisma.project.findMany({ where: { id: { in: ids } }, select: { slug: true } });
      await prisma.kanbanCard.deleteMany({ where: { projectSlug: { in: projects.map((p) => p.slug) } } });
      await prisma.project.deleteMany({ where: { id: { in: ids } } });
      await prisma.user.delete({ where: { id: founder.id } });
    }
  });
});
