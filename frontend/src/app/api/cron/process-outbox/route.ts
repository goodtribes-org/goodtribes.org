import { after, NextResponse } from "next/server";
import { resumeAiJobs } from "@/lib/aiJobs";
import { processAiBatches } from "@/lib/aiBatchSweep";
import { logger } from "@/lib/logger";
import { tellLateAiHelp } from "@/lib/aiHelp";
import { deleteOldJourneys } from "@/lib/testJourneys";
import { settleDuePhaseBonuses } from "@/lib/phaseBonus";
import { advanceDreamHandovers } from "@/lib/dreamHandover";
import { autoPublishImportedCalls } from "@/lib/fundingCalls/autoPublish";
import { processPendingOutboxEvents } from "@/lib/outbox";
// Side-effect import: registers every outbox handler this app knows about
// (see outboxHandlers.ts) before the sweep below runs. Without this, a
// pending event whose handler happens not to be registered in *this*
// process would be logged as "no handler registered" and left pending,
// even though the type is perfectly real.
import "@/lib/outboxHandlers";

export const dynamic = "force-dynamic";

// Meant to be called every minute or so by an external scheduler (see
// CLAUDE.md's cron-workflow conventions — the same GitHub Actions/
// Kubernetes CronJob pattern as every other /api/cron/* route). Sweeps
// pending OutboxEvent rows (src/lib/outbox.ts) that either skipped
// immediate processing (enqueued from inside a transaction) or had a
// transient failure on their first attempt.
//
// A missing CRON_SECRET fails closed rather than skipping the auth check —
// see /api/cron/github-sync for the reference pattern.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { processed, failed } = await processPendingOutboxEvents();

  // The AI jobs (steg 9, #552): take over fills whose process died. A fill
  // takes minutes, so it runs after the response — the CronJob's curl has
  // a 120 s limit.
  after(async () => {
    const r = await resumeAiJobs().catch((err) => (logger.error("ai jobs: sweep failed", { err: String(err) }), null));
    if (r && (r.resumed || r.failed)) logger.info("ai jobs: sweep", r);
  });

  // The batch queue (#585): send what's queued, collect ended batches and run
  // their continuations.
  after(async () => {
    const r = await processAiBatches().catch((err) => (logger.error("ai batch: sweep failed", { err: String(err) }), null));
    if (r && (r.submitted || r.collected || r.failed || r.direct)) logger.info("ai batch: sweep", r);
  });

  // Phase bonuses (#535) whose week has passed, also in projects nobody
  // opens — the arbetsyta and the timeline still settle on view too.
  after(async () => {
    const r = await settleDuePhaseBonuses().catch((err) => (logger.error("phase bonus: sweep failed", { err: String(err) }), null));
    if (r && (r.settled || r.failed)) logger.info("phase bonus: sweep", r);
  });

  // Released dreams (#667): ask the next one in turn, or give it to the first
  // who asked to take it over.
  after(async () => {
    const r = await advanceDreamHandovers().catch((err) => (logger.error("dream handover: sweep failed", { err: String(err) }), null));
    if (r && (r.asked || r.given || r.failed)) logger.info("dream handover: sweep", r);
  });

  // Imported funding calls, filled in by AI and published when complete
  // (beslut 10, #681). Off unless the flag funding-calls-autopublish is on.
  after(async () => {
    const r = await autoPublishImportedCalls().catch((err) => (logger.error("funding calls: auto-publish failed", { err: String(err) }), null));
    if (r && r.tried) logger.info("funding calls: auto-publish", r);
  });

  // "Be om AI-hjälp" (#1071): tell the one who asked when nothing came in time.
  after(async () => {
    await tellLateAiHelp().catch((err) => logger.error("ai help: late sweep failed", { err: String(err) }));
  });

  // Test journeys are deleted on the day the person was promised.
  after(async () => {
    const n = await deleteOldJourneys().catch((err) => (logger.error("test journeys: not deleted", { err: String(err) }), 0));
    if (n) logger.info("test journeys: deleted", { n });
  });

  return NextResponse.json({ ok: true, processed, failed });
}
