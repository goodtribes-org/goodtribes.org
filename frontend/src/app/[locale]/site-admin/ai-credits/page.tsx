import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { getAiSiteStatus } from "@/lib/anthropic";
import { getAiCreditStatus, monthlyGrantCapCredits } from "@/lib/aiCredits";
import { decideAiCredits } from "./actions";
import UsageSection from "./UsageSection";

// AI-krediter (#370): the site's monthly AI cap, and projects' applications
// for more credits. Admin-only tooling, hardcoded Swedish like the rest of
// site-admin. Credits only, never dollars (100 credits = $1).
export default async function AiCreditsAdminPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const [site, requests] = await Promise.all([
    getAiSiteStatus(),
    prisma.aiCreditRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      include: { project: { select: { id: true, title: true, slug: true, phase: true } }, requestedBy: { select: { name: true, email: true } } },
    }),
  ]);
  const statuses = await Promise.all(requests.map((r) => getAiCreditStatus(r.project.id)));
  const fmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short" });

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-bold text-dark-slate">AI-krediter</h1>
      <p className="text-sm text-dark-slate/60 mt-1">
        Varje projekt får 200 krediter för idéfasen. Därefter söker projektet om fler, högst {monthlyGrantCapCredits()} per månad. 100 krediter motsvarar ungefär 1 dollar.
      </p>

      <section className="mt-6 rounded-lg border border-muted-teal/40 bg-white p-5">
        <h2 className="text-sm font-semibold text-dark-slate">Hela sajten den här månaden</h2>
        <p className="mt-1 text-sm text-dark-slate/70">
          {site.usedPct} % av månadens AI-budget är använd.{" "}
          {site.paused ? <strong className="text-red-700">AI:n är pausad resten av månaden.</strong> : <>AI:n pausas av sig själv vid {site.pauseAtPct} %.</>}
        </p>
        <div className="mt-2 h-2 w-full max-w-md rounded-full bg-muted-teal/20" role="progressbar" aria-valuenow={site.usedPct} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full ${site.usedPct >= 80 ? "bg-red-500" : "bg-seagrass"}`} style={{ width: `${site.usedPct}%` }} />
        </div>
        <p className="mt-2 text-xs text-dark-slate/50">Allt räknas här: projektens krediter, coachen och AI utan projekt. Krediter som beviljas ryms inom samma tak.</p>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-dark-slate/60 uppercase tracking-wide mb-3">Ansökningar som väntar ({requests.length})</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-dark-slate/40">Inga ansökningar väntar.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {requests.map((r, i) => {
              const s = statuses[i];
              const max = Math.min(r.credits, s.grantableThisMonth);
              return (
                <div key={r.id} className="rounded-lg border border-muted-teal/40 bg-white p-5">
                  <p className="font-semibold text-dark-slate">
                    <Link href={`/projects/${r.project.slug}`} className="hover:underline">{r.project.title}</Link>
                  </p>
                  <p className="text-xs text-dark-slate/60">
                    {r.requestedBy?.name ?? r.requestedBy?.email ?? "Okänd"} · {fmt.format(r.createdAt)} · ber om {r.credits} krediter · har {s.left} kvar av {s.total} · kan beviljas {s.grantableThisMonth} till den här månaden
                  </p>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-dark-slate/80">{r.motivation}</p>

                  {max > 0 ? (
                    <form action={decideAiCredits.bind(null, r.id, true)} className="mt-4 flex flex-wrap items-end gap-2">
                      <label className="text-xs text-dark-slate/70">
                        Krediter
                        <input name="credits" type="number" min={1} max={max} defaultValue={max} className="mt-1 block w-24 rounded border border-muted-teal px-2 py-1 text-sm" />
                      </label>
                      <input name="note" placeholder="Hälsning till projektet (valfritt)" className="min-w-48 flex-1 rounded border border-muted-teal px-3 py-1.5 text-sm" />
                      <button type="submit" className="rounded bg-coral px-4 py-1.5 text-xs font-medium text-white hover:bg-watermelon">Bevilja</button>
                    </form>
                  ) : (
                    <p className="mt-4 text-xs text-dark-slate/60">Projektet har fått så mycket som går den här månaden.</p>
                  )}
                  <form action={decideAiCredits.bind(null, r.id, false)} className="mt-2 flex flex-wrap items-end gap-2">
                    <input name="note" placeholder="Varför inte (skickas till projektet)" className="min-w-48 flex-1 rounded border border-muted-teal px-3 py-1.5 text-sm" />
                    <button type="submit" className="rounded border border-red-300 px-4 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">Avslå</button>
                  </form>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <UsageSection month={month} />
    </div>
  );
}
