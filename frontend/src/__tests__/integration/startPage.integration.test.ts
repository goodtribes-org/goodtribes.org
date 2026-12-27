/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { getStartPageData } from "@/components/ny-startsida/startPageData";

// Outside Next there is no cache to put anything in.
jest.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f, revalidateTag: jest.fn() }));

const s = `start-${Date.now()}`;
const users: string[] = [];
const user = async (key: string, data: { showProfile?: boolean; image?: string; email?: string }) => {
  const u = await prisma.user.create({ data: { email: `${key}-${s}@test.goodtribes.org`, name: `${key} Efternamn`, ...data } });
  users.push(u.id);
  return u.id;
};

afterAll(async () => {
  await prisma.project.deleteMany({ where: { slug: { startsWith: s } } });
  await prisma.user.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

describe("the start page's content (#1020)", () => {
  it("names only people who chose to show their profile, counts no agents, and leaves drafts out", async () => {
    const seen = await user("Synlig", { showProfile: true, image: "https://example.com/a.webp" });
    const quiet = await user("Tyst", { showProfile: false, image: "https://example.com/b.webp" });
    const agent = await user("Agent", { email: `agent-${s}@agent.invalid`, showProfile: true, image: "https://example.com/c.webp" });
    const base = { ownerId: seen, imageUrl: "https://example.com/p.webp", phase: "PILOT" as const };
    await prisma.project.create({
      data: {
        ...base, slug: `${s}-a`, title: "Synligt", publishedAt: new Date(),
        members: { create: [{ userId: seen, role: "FOUNDER" }, { userId: quiet, role: "MEMBER" }, { userId: agent, role: "MEMBER" }] },
      },
    });
    await prisma.project.create({ data: { ...base, slug: `${s}-b`, title: "Utkast", publishedAt: null } });

    const { projects, dreams } = await getStartPageData("sv");
    const mine = projects.find((p) => p.slug === `${s}-a`);
    expect(mine?.people.map((p) => p.name)).toEqual(["Synlig"]);
    expect(mine?.count).toBe(2);
    expect(JSON.stringify([projects, dreams])).not.toContain(`${s}-b`);
    expect(JSON.stringify(projects)).not.toContain("Tyst");
  });
});
