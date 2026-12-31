// Two in the same canvas box: the second sees the first one's words before they are replaced.
import { prisma } from "@/lib/prisma";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), notFound: jest.fn() }));
let mockMe = "";
jest.mock("../../auth", () => ({ auth: async () => ({ user: { id: mockMe } }) }));

import { saveLeanCanvasField } from "@/lib/projectTextSave";
import { updateLeanCanvasBlock } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/actions";
import { updateImpactModelBlock } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/actions";
import { updateValuePropositionBlock } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/actions";

const slug = `seen-${process.pid}`;
let project = "";
const form = (seen: string, value: string) => { const f = new FormData(); f.set("seen", seen); f.set("value", value); return f; };

beforeAll(async () => {
  mockMe = (await prisma.user.create({ data: { email: `${slug}@test.goodtribes.org`, name: "Leila" } })).id;
  project = (await prisma.project.create({ data: { slug, title: "Lunch", ownerId: mockMe, tags: [], sdgGoals: [], members: { create: { userId: mockMe, role: "FOUNDER" } } } })).id;
});
afterAll(async () => {
  await prisma.project.deleteMany({ where: { slug } });
  await prisma.user.deleteMany({ where: { id: mockMe } });
});

test.each([
  ["canvas", (f: FormData) => updateLeanCanvasBlock(slug, "solution", f), async () => (await prisma.leanCanvas.findUnique({ where: { projectSlug: slug } }))?.solution, () => prisma.leanCanvasVersion.count({ where: { projectSlug: slug } })],
  ["value proposition", (f: FormData) => updateValuePropositionBlock(slug, "vpProducts", f), async () => (await prisma.valueProposition.findUnique({ where: { projectSlug: slug } }))?.vpProducts, () => prisma.valuePropositionVersion.count({ where: { projectSlug: slug } })],
  ["impact model", (f: FormData) => updateImpactModelBlock(slug, "issue", f), async () => (await prisma.impactModel.findUnique({ where: { projectSlug: slug } }))?.issue, () => prisma.impactModelVersion.count({ where: { projectSlug: slug } })],
])("%s", async (_name, save, now, versions) => {
  expect((await save(form("", "A")))?.newer).toBeUndefined();
  expect((await save(form("A", "B")))?.newer).toBeUndefined();
  expect(await save(form("A", "C"))).toEqual({ newer: "B" });
  expect(await now()).toBe("B");
  expect(await versions()).toBe(2);
  // Having seen it, the person may still choose their own.
  expect((await save(form("B", "C")))?.newer).toBeUndefined();
  const both = await Promise.all([save(form("C", "D")), save(form("C", "E"))]);
  expect(both.filter((r) => r?.newer !== undefined)).toHaveLength(1);
  expect(await versions()).toBe(4);
});

test("an accepted proposal saves as before, without what was seen", async () => {
  expect(await saveLeanCanvasField(slug, project, "solution", "F", mockMe)).toBeNull();
  expect((await prisma.leanCanvas.findUniqueOrThrow({ where: { projectSlug: slug } })).solution).toBe("F");
});
