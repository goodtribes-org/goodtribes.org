import { prisma } from "@/lib/prisma";
import { CALL_SELECT, callJson, callWhere, pageArgs, paged, parsePage, parseSdg } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const sdg = parseSdg(params);
    const rows = await prisma.fundingCall.findMany({ where: { ...callWhere(), ...(sdg ? { sdgGoals: { has: sdg } } : {}) }, select: CALL_SELECT, ...pageArgs(page) });
    return paged(rows, page, callJson);
  });
export const OPTIONS = publicApiOptions;
