// Det publika API:t (#607) against a real Postgres: drafts, hidden and removed
// projects never show, unverified impact reports never show, and no answer
// carries an email or a person's name.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({ redisPub: { incr: async () => 1, expire: async () => 1, get: async () => null } }));

import { GET as listProjects } from "@/app/api/v1/projects/route";
import { GET as getProject } from "@/app/api/v1/projects/[slug]/route";
import { GET as listReports } from "@/app/api/v1/impact-reports/route";
import { GET as listIdeas } from "@/app/api/v1/ideas/route";

const s = `${process.pid}-pubapi`;
const req = (path: string) => new Request(`http://test${path}`);
const json = async (r: Response) => ({ status: r.status, body: await r.json() });

describe("the public API (integration)", () => {
  let ownerId = "";
  const slugs = { pub: `pub-${s}`, draft: `draft-${s}`, hidden: `hidden-${s}`, removed: `removed-${s}`, openDream: `opendream-${s}`, draftDream: `draftdream-${s}` };

  beforeAll(async () => {
    const owner = await prisma.user.create({ data: { email: `owner-${s}@test.goodtribes.org`, name: "Hemlig Person" } });
    ownerId = owner.id;
    const now = new Date();
    const base = { ownerId, tags: [], sdgGoals: [4] };
    const pub = await prisma.project.create({ data: { ...base, slug: slugs.pub, title: "Publikt", publishedAt: now } });
    await prisma.project.create({ data: { ...base, slug: slugs.draft, title: "Utkast" } });
    await prisma.project.create({ data: { ...base, slug: slugs.hidden, title: "Dolt", publishedAt: now, hiddenAt: now } });
    await prisma.project.create({ data: { ...base, slug: slugs.removed, title: "Borttaget", publishedAt: now, removedAt: now } });
    await prisma.impactReport.createMany({
      data: [
        { projectId: pub.id, sdgGoals: [4], metricDescription: `verifierad-${s}`, metricValue: 10, verifiedAt: now, verifiedById: ownerId, createdById: ownerId },
        { projectId: pub.id, sdgGoals: [4], metricDescription: `overifierad-${s}`, metricValue: 99, createdById: ownerId },
      ],
    });
    // /ideas lists open dreams since #620: an open one, and one still a draft.
    await prisma.project.create({ data: { ...base, slug: slugs.openDream, title: `idé-open-${s}`, publishedAt: now, openForHelpAt: now } });
    await prisma.project.create({ data: { ...base, slug: slugs.draftDream, title: `idé-draft-${s}`, openForHelpAt: now } });
  });

  afterAll(async () => {
    await prisma.project.deleteMany({ where: { slug: { in: Object.values(slugs) } } });
    await prisma.user.delete({ where: { id: ownerId } }).catch(() => {});
  });

  it("lists only published, visible projects", async () => {
    const { status, body } = await json(await listProjects(req("/api/v1/projects?limit=50&sdg=4")));
    expect(status).toBe(200);
    const listed = body.items.map((p: { slug: string }) => p.slug);
    expect(listed).toContain(slugs.pub);
    for (const hidden of [slugs.draft, slugs.hidden, slugs.removed]) expect(listed).not.toContain(hidden);
  });

  it("a draft, hidden or removed project is a 404 by slug", async () => {
    for (const slug of [slugs.draft, slugs.hidden, slugs.removed]) {
      expect((await getProject(req(`/api/v1/projects/${slug}`), { params: Promise.resolve({ slug }) })).status).toBe(404);
    }
    const { body } = await json(await getProject(req(`/api/v1/projects/${slugs.pub}`), { params: Promise.resolve({ slug: slugs.pub }) }));
    expect(body.impactReports.map((r: { description: string }) => r.description)).toEqual([`verifierad-${s}`]);
  });

  it("shows only verified impact reports", async () => {
    const { body } = await json(await listReports(req(`/api/v1/impact-reports?project=${slugs.pub}`)));
    expect(body.items.map((r: { description: string }) => r.description)).toEqual([`verifierad-${s}`]);
  });

  it("never shows a draft dream, and no answer carries personal data", async () => {
    const ideas = await json(await listIdeas(req("/api/v1/ideas?limit=50")));
    const titles = ideas.body.items.map((i: { title: string }) => i.title);
    expect(titles).toContain(`idé-open-${s}`);
    expect(titles).not.toContain(`idé-draft-${s}`);
    const all = JSON.stringify([ideas.body, (await json(await listProjects(req("/api/v1/projects?limit=50")))).body]);
    expect(all).not.toContain("Hemlig Person");
    expect(all).not.toContain(`owner-${s}`);
    expect(all).not.toContain(ownerId);
  });
});
