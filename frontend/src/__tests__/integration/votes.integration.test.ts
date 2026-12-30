// A vote is a positive share of the poll's own options, cast in the poll's own project.
import { prisma } from "@/lib/prisma";

const me = { id: "" };
jest.mock("../../auth", () => ({ auth: async () => ({ user: { id: me.id } }) }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (f: unknown) => f }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), notFound: jest.fn() }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k, getLocale: async () => "sv" }));

import { castVote, closePoll } from "@/app/[locale]/projects/[slug]/(workspace)/polls/actions";
import { castImpactFundVote } from "@/app/[locale]/impact-fond/actions";
import { castCouncilVote } from "@/app/[locale]/granskningsradet/actions";

const s = `${process.pid}-votes`;
const ids: Record<string, string> = {};
const slugs = { a: `a-${s}`, b: `b-${s}` };
let poll = "", yes = "", no = "", platform = "", choice = "";
const given = () => prisma.pollVote.findMany({ where: { pollId: poll }, select: { pollOptionId: true, tokenWeight: true } });

beforeAll(async () => {
  for (const k of ["Anna", "Bo"]) ids[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
  for (const [k, who] of [["a", "Anna"], ["b", "Bo"]] as const) {
    const p = await prisma.project.create({ data: { slug: slugs[k], title: k, ownerId: ids[who], tags: [], sdgGoals: [], publishedAt: new Date() } });
    await prisma.projectMember.create({ data: { projectId: p.id, userId: ids[who], role: "FOUNDER" } });
  }
  const made = await prisma.poll.create({ data: { projectSlug: slugs.a, title: "Vart?", createdById: ids.Anna, options: { create: [{ label: "Ja" }, { label: "Nej" }] } }, include: { options: true } });
  poll = made.id;
  yes = made.options.find((o) => o.label === "Ja")!.id;
  no = made.options.find((o) => o.label === "Nej")!.id;
  const shared = await prisma.platformPoll.create({ data: { title: s, type: "impact_fund", createdById: ids.Anna, options: { create: [{ label: "En" }] } }, include: { options: true } });
  platform = shared.id;
  choice = shared.options[0].id;
});

afterAll(async () => {
  await prisma.platformPoll.deleteMany({ where: { id: platform } });
  await prisma.project.deleteMany({ where: { slug: { in: Object.values(slugs) } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
});

it("a team votes and closes only in its own project", async () => {
  me.id = ids.Bo;
  expect(await castVote(poll, [{ optionId: yes, weight: 1 }], slugs.b)).toHaveProperty("error");
  expect(await closePoll(poll, slugs.b)).toHaveProperty("error");
  expect(await given()).toEqual([]);
  expect((await prisma.poll.findUnique({ where: { id: poll } }))?.status).toBe("open");
});

it("refuses a negative share, someone else's option and the same option twice", async () => {
  me.id = ids.Anna;
  expect(await castVote(poll, [{ optionId: yes, weight: 1 }], slugs.a)).toEqual({ success: true });
  for (const bad of [[{ optionId: yes, weight: 100 }, { optionId: no, weight: -99 }], [{ optionId: choice, weight: 1 }], [{ optionId: yes, weight: 0.5 }, { optionId: yes, weight: 0.5 }]]) {
    expect(await castVote(poll, bad, slugs.a)).toEqual({ error: "Invalid vote" });
  }
  // The vote already given stands.
  expect(await given()).toEqual([{ pollOptionId: yes, tokenWeight: 1 }]);
});

it.each([["the Impact fund", castImpactFundVote], ["the council", castCouncilVote]])("the same holds for %s", async (_, cast) => {
  me.id = ids.Anna;
  expect(await cast(platform, [{ optionId: choice, weight: -5 }])).toEqual({ error: "Invalid vote" });
  expect(await cast(platform, [{ optionId: yes, weight: 1 }])).toEqual({ error: "Invalid vote" });
  expect(await cast(platform, [{ optionId: choice, weight: 1 }])).toEqual({ success: true });
});
