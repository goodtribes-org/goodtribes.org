import { prisma } from "@/lib/prisma";
import { IDEA_SELECT, ideaJson, ideaWhere, pageArgs, paged, parsePage } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const rows = await prisma.idea.findMany({ where: ideaWhere(params), select: IDEA_SELECT, ...pageArgs(page) });
    return paged(rows, page, ideaJson);
  });
export const OPTIONS = publicApiOptions;
