import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { logger } from "@/lib/logger";
import { PUBLIC_API_RATE_LIMIT } from "@/lib/publicApi";

// The public API's routes (#607): no login, open to any origin, read only,
// a limit per IP (fails open when Redis is down, like every rate limit here)
// and a short shared cache.

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60, s-maxage=60",
};

export function publicApiOptions() {
  return new NextResponse(null, { status: 204, headers: { ...HEADERS, "Access-Control-Max-Age": "86400" } });
}

export function publicApiError(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { ...HEADERS, "Cache-Control": "no-store" } });
}

export async function publicApi(request: Request, handler: (params: URLSearchParams) => Promise<unknown | null>) {
  if (!(await checkRateLimit(`rl:api-v1:${getClientIp(request)}`, PUBLIC_API_RATE_LIMIT, 60))) {
    return NextResponse.json({ error: "För många anrop. Försök igen om en minut." }, { status: 429, headers: { ...HEADERS, "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  try {
    const body = await handler(new URL(request.url).searchParams);
    if (body === null) return publicApiError(404, "Finns inte");
    return NextResponse.json(body, { headers: HEADERS });
  } catch (err) {
    logger.error("public api failed", { path: new URL(request.url).pathname, error: err instanceof Error ? err.message : String(err) });
    return publicApiError(500, "Något gick fel");
  }
}
