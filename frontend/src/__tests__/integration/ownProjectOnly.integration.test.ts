// An action in one project never reaches another one, and following a project
// is not being in its team.
import { prisma } from "@/lib/prisma";

const me = { id: "" };
jest.mock("../../auth", () => ({ auth: async () => ({ user: { id: me.id } }) }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), notFound: jest.fn() }));

import { deleteWikiPage, updateWikiPage } from "@/app/[locale]/projects/[slug]/(workspace)/wiki/actions";
import { endRecurringFundingSource } from "@/app/[locale]/projects/[slug]/(workspace)/funding/recurring/actions";
import { createCalendarEvent } from "@/app/[locale]/projects/[slug]/(workspace)/calendar/actions";

const s = `${process.pid}-own`;
const ids: Record<string, string> = {};
const slugs = { a: `a-${s}`, b: `b-${s}` };
let page = "";
let source = "";
const form = (o: Record<string, string>) => Object.entries(o).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());
const as = (who: string) => { me.id = ids[who]; };
const text = async () => (await prisma.wikiPage.findUnique({ where: { id: page } }))?.content;

beforeAll(async () => {
  for (const k of ["Anna", "Bo", "Folke"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
  const make = (slug: string, ownerId: string) => prisma.project.create({ data: { slug, title: slug, ownerId, tags: [], sdgGoals: [], publishedAt: new Date() } });
  const a = await make(slugs.a, ids.Anna);
  const b = await make(slugs.b, ids.Bo);
  await prisma.projectMember.createMany({ data: [
    { projectId: a.id, userId: ids.Anna, role: "FOUNDER" },
    { projectId: a.id, userId: ids.Folke, role: "FOLLOWER" },
    { projectId: b.id, userId: ids.Bo, role: "FOUNDER" },
  ] });
  page = (await prisma.wikiPage.create({ data: { projectSlug: slugs.a, slug: "start", title: "Start", content: "Vår text", createdById: ids.Anna } })).id;
  source = (await prisma.recurringFundingSource.create({ data: { projectId: a.id, label: "Hyra", type: "MEMBERSHIP_FEES", interval: "MONTHLY", amountSek: 100, createdById: ids.Anna, startedAt: new Date() } })).id;
});

afterAll(async () => {
  await prisma.project.deleteMany({ where: { slug: { in: Object.values(slugs) } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
});

it("a lead elsewhere can't change, delete or end anything here", async () => {
  as("Bo");
  await updateWikiPage(page, slugs.b, form({ title: "Nytt", content: "Annan text" }));
  await deleteWikiPage(page, slugs.b);
  await endRecurringFundingSource(source, slugs.b);
  expect(await text()).toBe("Vår text");
  expect((await prisma.recurringFundingSource.findUnique({ where: { id: source } }))?.endedAt).toBeNull();
});

it("a follower reads the wiki and leaves the calendar alone", async () => {
  as("Folke");
  await updateWikiPage(page, slugs.a, form({ title: "Nytt", content: "Annan text" }));
  await createCalendarEvent(slugs.a, form({ title: "Träff", type: "custom", startsAt: "2027-01-10T10:00" }));
  expect(await text()).toBe("Vår text");
  expect(await prisma.calendarEvent.count({ where: { projectSlug: slugs.a } })).toBe(0);
});

it("the team still can", async () => {
  as("Anna");
  await updateWikiPage(page, slugs.a, form({ title: "Start", content: "Ny text" }));
  expect(await text()).toBe("Ny text");
  await createCalendarEvent(slugs.a, form({ title: "Träff", type: "custom", startsAt: "2027-01-10T10:00" }));
  expect(await prisma.calendarEvent.count({ where: { projectSlug: slugs.a } })).toBe(1);
  await endRecurringFundingSource(source, slugs.a);
  expect((await prisma.recurringFundingSource.findUnique({ where: { id: source } }))?.endedAt).not.toBeNull();
  await deleteWikiPage(page, slugs.a);
  expect(await text()).toBeUndefined();
});
