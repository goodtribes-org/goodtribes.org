// Besök per sida och dag (#683), against a real Postgres: visits to two
// projects' boards count on one row for the pattern, concurrent visits all
// count, and the report lists unvisited pages too.
import { prisma } from "@/lib/prisma";
import { recordPageVisit, pageVisitReport } from "@/lib/pageVisits";

const day = new Date("2031-03-04T10:00:00Z");

describe("page visits (integration)", () => {
  afterAll(async () => {
    await prisma.pageVisit.deleteMany({ where: { day: new Date("2031-03-04T00:00:00Z") } });
  });

  it("counts under the pattern, never the address, and every visit counts", async () => {
    await Promise.all([
      recordPageVisit("/sv/projects/ett-projekt/tasks", day),
      recordPageVisit("/sv/projects/ett-annat/tasks", day),
      recordPageVisit("/en/projects/ett-tredje/tasks", day),
      recordPageVisit("/sv/finns-inte/alls", day),
    ]);
    const rows = await prisma.pageVisit.findMany({ where: { day: new Date("2031-03-04T00:00:00Z") }, orderBy: { page: "asc" } });
    expect(rows.map((r) => [r.page, r.count])).toEqual([
      ["(okänd)", 1],
      ["/projects/[slug]/tasks", 3],
    ]);

    const report = await pageVisitReport(30, day);
    expect(report.rows.find((r) => r.page === "/projects/[slug]/tasks")).toMatchObject({ total: 3, days: 1 });
    expect(report.rows.find((r) => r.page === "/projects/new")).toMatchObject({ total: 0, days: 0, last: null });
    expect(report.rows.some((r) => r.page === "/[...rest]")).toBe(false);
  });
});
