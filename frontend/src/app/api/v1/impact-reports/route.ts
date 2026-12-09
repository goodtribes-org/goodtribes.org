import { prisma } from "@/lib/prisma";
import { pageArgs, paged, parsePage, parseSdg, REPORT_SELECT, reportJson, VERIFIED_REPORT_WHERE } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

// Verified reports only, as reported: never summed (see lib/impactReports.ts).
export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const sdg = parseSdg(params);
    const project = params.get("project");
    const rows = await prisma.impactReport.findMany({
      where: { ...VERIFIED_REPORT_WHERE, ...(sdg ? { sdgGoals: { has: sdg } } : {}), ...(project ? { project: { ...VERIFIED_REPORT_WHERE.project, slug: project } } : {}) },
      select: REPORT_SELECT,
      ...pageArgs(page),
    });
    return paged(rows, page, reportJson);
  });
export const OPTIONS = publicApiOptions;
