import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { isBot } from "@/lib/pageVisitRules";
import { recordPageVisit } from "@/lib/pageVisits";
import { logger } from "@/lib/logger";

// Besök per sida och dag (målbilden, beslut 5, #683). The page sends its
// path when it's shown (components/PageVisitBeacon.tsx); the visit is
// counted under the page's route pattern. No cookie is read or set, and
// nothing about the visitor is stored: the IP is only part of a Redis
// rate-limit key that expires in a minute.
export async function POST(request: Request) {
  if (isBot(request.headers.get("user-agent"))) return new NextResponse(null, { status: 204 });
  if (!(await checkRateLimit(`visit:${getClientIp(request)}`, 120, 60))) return new NextResponse(null, { status: 204 });
  let path: unknown;
  try {
    path = ((await request.json()) as { path?: unknown })?.path;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (typeof path !== "string" || !path.startsWith("/")) return new NextResponse(null, { status: 400 });
  try {
    await recordPageVisit(path);
  } catch (err) {
    // A visit that isn't counted never breaks a page.
    logger.error("page visit: not counted", { err: String(err) });
  }
  return new NextResponse(null, { status: 204 });
}
