import { prisma } from "@/lib/prisma";
import { openDreamWhere, pageArgs, paged, parsePage, projectJson, PROJECT_SELECT } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

// The ideas are open dreams since #620: the same shape as /projects.
export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const rows = await prisma.project.findMany({ where: openDreamWhere(params), select: PROJECT_SELECT, ...pageArgs(page) });
    return paged(rows, page, projectJson);
  });
export const OPTIONS = publicApiOptions;
