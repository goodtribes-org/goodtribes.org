import { NextResponse } from "next/server";
import { checkBearer } from "@/lib/adminOpsRules";
import { adminJobStatus } from "@/lib/adminOps";

export const dynamic = "force-dynamic";

// The state of the admin API's background jobs (#584): GET ?ids=a,b,c
export async function GET(request: Request) {
  const auth = checkBearer(request.headers.get("authorization"), process.env.ADMIN_OPS_TOKEN);
  if (auth === "not_configured") return NextResponse.json({ error: "ADMIN_OPS_TOKEN not configured" }, { status: 503 });
  if (auth === "unauthorized") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
  if (!ids.length) return NextResponse.json({ error: "ids is required" }, { status: 400 });
  return NextResponse.json({ jobs: await adminJobStatus(ids) });
}
