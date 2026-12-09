import { NextResponse } from "next/server";
import { checkBearer, parseAdminOpRequest } from "@/lib/adminOpsRules";
import { resolveActor, runAdminOp } from "@/lib/adminOps";

export const dynamic = "force-dynamic";

// The admin API (#584): a site admin's own actions on projects, without the
// browser. Fails closed without ADMIN_OPS_TOKEN (503) and refuses a wrong
// token (401), like /api/cron/*. The ops and their limits are in
// lib/adminOpsRules.ts: nothing here publishes, deletes, moves tokens or
// money, or decides a gate.
//
// POST { action, projects: [slug], actingAs: <site admin user id or email>, requestedBy, blocks?, overwrite? }
export async function POST(request: Request) {
  const auth = checkBearer(request.headers.get("authorization"), process.env.ADMIN_OPS_TOKEN);
  if (auth === "not_configured") return NextResponse.json({ error: "ADMIN_OPS_TOKEN not configured" }, { status: 503 });
  if (auth === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = parseAdminOpRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const actor = await resolveActor(parsed.req.actingAs);
  if (!actor) return NextResponse.json({ error: "actingAs is not a site admin" }, { status: 403 });

  const results = await runAdminOp(parsed.req, actor);
  return NextResponse.json({ action: parsed.req.action, results });
}
