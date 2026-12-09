import { prisma } from "@/lib/prisma";
import { CHALLENGE_SELECT, CHALLENGE_WHERE, challengeJson, pageArgs, paged, parsePage } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request) =>
  publicApi(request, async (params) => {
    const page = parsePage(params);
    const rows = await prisma.challenge.findMany({ where: CHALLENGE_WHERE, select: CHALLENGE_SELECT, ...pageArgs(page) });
    return paged(rows, page, (c) => challengeJson(c));
  });
export const OPTIONS = publicApiOptions;
