import { prisma } from "@/lib/prisma";
import { pageArgs, paged, parsePage, projectJson, projectWhere, PROJECT_SELECT } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const rows = await prisma.project.findMany({ where: projectWhere(params), select: PROJECT_SELECT, ...pageArgs(page) });
    return paged(rows, page, projectJson);
  });
export const OPTIONS = publicApiOptions;
