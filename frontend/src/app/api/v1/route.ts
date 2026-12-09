import { apiIndex } from "@/lib/publicApi";
import { publicApi, publicApiOptions } from "@/lib/publicApiRoute";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => publicApi(request, async () => apiIndex());
export const OPTIONS = publicApiOptions;
