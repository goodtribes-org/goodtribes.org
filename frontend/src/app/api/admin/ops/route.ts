import { NextResponse } from "next/server";
import { parseAdminOpRequest } from "@/lib/adminOpsRules";
import { authenticateAdminOps } from "@/lib/adminOpsAuth";
import { resolveActor, runAdminOp } from "@/lib/adminOps";

export const dynamic = "force-dynamic";

// The admin API (#584): a site admin's own actions on projects, without the
// browser. Called with a site admin's API key (#588, made on
// /site-admin/api-keys; the key's owner acts) or the shared ADMIN_OPS_TOKEN
// (with actingAs). 401 for a wrong or dead key, 503 when neither is set up.
// The ops and their limits are in lib/adminOpsRules.ts: nothing here
// publishes, deletes, moves tokens or money, or decides a gate.
//
// POST { action, projects: [slug], requestedBy, actingAs? (token only), blocks?, overwrite? }
export async function POST(request: Request) {
  const caller = await authenticateAdminOps(request.headers.get("authorization"));
  if ("error" in caller) {
    return caller.error === 503
      ? NextResponse.json({ error: "admin API not configured" }, { status: 503 })
      : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseAdminOpRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  let actor: { id: string } | null;
  if (caller.kind === "key") actor = { id: caller.userId };
  else {
    if (!parsed.req.actingAs) return NextResponse.json({ error: "actingAs is required with the shared token" }, { status: 400 });
    actor = await resolveActor(parsed.req.actingAs);
  }
  if (!actor) return NextResponse.json({ error: "actingAs is not a site admin" }, { status: 403 });

  const results = await runAdminOp(parsed.req, actor);
  return NextResponse.json({ action: parsed.req.action, results });
}
