import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { tell, type Say } from "@/lib/testJourneys";

// The test journey's box tells what the person did (Niklas 2026-12-28). The
// link's token is the only key; no session is read, so nothing ties the
// answers to an account.
export async function POST(request: Request) {
  if (!(await checkRateLimit(`provresa:${getClientIp(request)}`, 120, 60))) return NextResponse.json({ error: "wait" }, { status: 429 });
  let body: Say & { token?: unknown };
  try {
    body = (await request.json()) ?? {};
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  try {
    const state = await tell(body.token, body);
    return state ? NextResponse.json({ state }) : NextResponse.json({ error: "gone" }, { status: 404 });
  } catch (err) {
    logger.error("test journey: not saved", { err: String(err) });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
