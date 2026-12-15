import { NextResponse } from "next/server";
import { runCostWatch } from "@/lib/aiCostWatch";

export const dynamic = "force-dynamic";

// Kostnadsvakten (#734): once a day, from the CronJob ai-cost-watch
// (chart/values.yaml's appCronJobs). Compares what Anthropic and Azure
// charged with the AiCall log and notifies the site admins when something is
// off. No AI calls. A missing CRON_SECRET fails closed, like every cron route.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const r = await runCostWatch();
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
