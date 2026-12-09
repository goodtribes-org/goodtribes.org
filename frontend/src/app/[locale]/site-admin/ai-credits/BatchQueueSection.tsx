import { prisma } from "@/lib/prisma";
import { isAiBatchOn } from "@/lib/aiBatch";
import { retryBatchRequest } from "./actions";

// Batch-kön (#585): what waits, what's sent, and what failed. A failed
// request that was never charged can be sent again.

const STATUS_TEXT = { QUEUED: "I kön", SUBMITTED: "Skickade", HANDLING: "Hanteras", DONE: "Klara", FAILED: "Misslyckade" } as const;

export default async function BatchQueueSection() {
  const [on, counts, failed] = await Promise.all([
    isAiBatchOn(),
    prisma.aiBatchRequest.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.aiBatchRequest.findMany({
      where: { status: "FAILED" },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, task: true, projectId: true, resultType: true, lastError: true, attempts: true, aiCallId: true, updatedAt: true },
    }),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<Record<keyof typeof STATUS_TEXT, number>>;
  const fmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="mt-8" id="batch">
      <h2 className="text-sm font-semibold text-dark-slate/60 uppercase tracking-wide mb-3">Batch-kön</h2>
      <div className="rounded-lg border border-muted-teal/40 bg-white p-5 text-sm text-dark-slate">
        <p className="text-dark-slate/70">
          {on
            ? "På: agenternas sammanfattningar och kortförslag skickas som en batch till halva priset. Svaret kommer oftast inom en timme."
            : "Av: allt körs direkt. Slå på ”Batch-kö för bakgrunds-AI” bland funktionsflaggorna för att köra bakgrundsarbete till halva priset."}
        </p>
        <p className="mt-2 text-xs text-dark-slate/60">
          {(Object.keys(STATUS_TEXT) as (keyof typeof STATUS_TEXT)[]).map((s) => `${STATUS_TEXT[s]} ${count[s] ?? 0}`).join(" · ")}
        </p>
        {failed.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2">
            {failed.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium">{f.task}</span>
                <span className="text-dark-slate/50">
                  {fmt.format(f.updatedAt)} · {f.resultType ?? "fel"} efter {f.attempts} försök{f.lastError ? ` · ${f.lastError.slice(0, 120)}` : ""}
                </span>
                {f.aiCallId === null ? (
                  <form action={retryBatchRequest.bind(null, f.id)}>
                    <button type="submit" className="rounded border border-muted-teal px-2 py-0.5 text-xs hover:bg-muted-teal/10">Kör om</button>
                  </form>
                ) : (
                  <span className="text-dark-slate/40">svaret kom men kunde inte sparas</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
