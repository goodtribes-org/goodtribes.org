import { NextResponse } from "next/server";
import { authenticateAdminOps } from "@/lib/adminOpsAuth";
import { adminJobStatus } from "@/lib/adminOps";

export const dynamic = "force-dynamic";

// The state of the admin API's background jobs (#584): GET ?ids=a,b,c
export async function GET(request: Request) {
  const caller = await authenticateAdminOps(request.headers.get("authorization"));
  if ("error" in caller) {
    return caller.error === 503
      ? NextResponse.json({ error: "admin API not configured" }, { status: 503 })
      : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
  if (!ids.length) return NextResponse.json({ error: "ids is required" }, { status: 400 });
  return NextResponse.json({ jobs: await adminJobStatus(ids) });
}
