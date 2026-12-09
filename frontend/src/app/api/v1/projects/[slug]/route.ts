import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { projectJson, PROJECT_SELECT, REPORT_SELECT, reportJson } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request, { params }: { params: Promise<{ slug: string }> }) =>
  publicApi(request, async () => {
    const { slug } = await params;
    const project = await prisma.project.findFirst({
      where: { slug, ...PUBLIC_PROJECT_WHERE },
      select: { ...PROJECT_SELECT, impactReports: { where: { verifiedAt: { not: null } }, orderBy: { verifiedAt: "desc" }, select: REPORT_SELECT } },
    });
    if (!project) return null;
    const { impactReports, ...p } = project;
    return { ...projectJson(p), impactReports: impactReports.map(reportJson) };
  });
export const OPTIONS = publicApiOptions;
