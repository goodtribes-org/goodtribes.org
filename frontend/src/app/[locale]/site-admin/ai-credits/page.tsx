import { prisma } from "@/lib/prisma";
import CreditEvidence from "@/components/CreditEvidence";
import { getCreditEvidence } from "@/lib/creditEvidence";
import { Link } from "@/i18n/navigation";
import { getAiSiteStatus } from "@/lib/anthropic";
import { AI_POOLS, creditsFromMicro, getAiCreditSources, getAiCreditStatus, getAiPoolStatus, monthlyGrantCapCredits, type AiCreditSource, type AiPoolAccount } from "@/lib/aiCredits";
import { decideAiCredits, topUpPool } from "./actions";
import UsageSection from "./UsageSection";
import BatchQueueSection from "./BatchQueueSection";

// AI-krediter (#370): the site's monthly AI cap, and projects' applications
// for more credits. Admin-only tooling, hardcoded Swedish like the rest of
// site-admin. Credits only, never dollars (100 credits = $1).

const POOL_TEXT: Record<AiPoolAccount, { name: string; what: string }> = {
  INTRO_POOL: { name: "Introduktionspotten", what: "Betalar för det som görs innan ett projekt finns: Drömguiden, Drömsamtalet och projektplanen från Idéverkstaden." },
  PLATFORM_POOL: { name: "Plattformspotten", what: "Betalar för GoodTribes eget arbete, i dag förslagen för utlysningar." },
};

function sourceLabel(ref: string): string {
  if (ref === "idea-pot") return "idépotten";
  if (ref.startsWith("request:")) return "beviljad ansökan";
  return ref;
}

function SourceLine({ sources }: { sources: AiCreditSource[] }) {
  if (sources.length === 0) return null;
  return (
    <p className="text-xs text-dark-slate/50">
      Per källa: {sources.map((s) => `${sourceLabel(s.ref)} ${Math.max(0, creditsFromMicro(s.leftMicro))} av ${creditsFromMicro(s.grantedMicro)}`).join(" · ")}
    </p>
  );
}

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
  const [statuses, sources, pools] = await Promise.all([
    Promise.all(requests.map((r) => getAiCreditStatus(r.project.id))),
    Promise.all(requests.map((r) => getAiCreditSources(r.project.id))),
    Promise.all(AI_POOLS.map((a) => getAiPoolStatus(a))),
  ]);
  const evidence = await Promise.all(requests.map((r) => getCreditEvidence(r.project)));
  const fmt = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short" });

  const siteResets = new Date(site.period.end).toLocaleString("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-bold text-dark-slate">AI-krediter</h1>
      <p className="text-sm text-dark-slate/60 mt-1">
        Varje projekt får 200 krediter för drömfasen. Därefter söker projektet om fler, högst {monthlyGrantCapCredits()} per månad. 100 krediter motsvarar ungefär 1 dollar.
      </p>

      <section className="mt-6 rounded-lg border border-muted-teal/40 bg-white p-5">
        <h2 className="text-sm font-semibold text-dark-slate">{site.period.kind === "credit" ? "Hela sajten den här kreditperioden" : "Hela sajten den här månaden"}</h2>
        <p className="mt-1 text-sm text-dark-slate/70">
          {site.usedPct} % av {site.period.kind === "credit" ? "periodens" : "månadens"} AI-budget är använd.{" "}
          {site.paused ? (
            <strong className="text-red-700">AI:n är pausad till {siteResets}.</strong>
          ) : (
            <>AI:n pausas av sig själv vid {site.pauseAtPct} %. Taket nollställs {siteResets}.</>
          )}
        </p>
        {site.period.kind === "credit" && (
          <p className="mt-1 text-xs text-dark-slate/50">Perioden följer Claude-krediten (ANTHROPIC_CREDIT_PERIOD_ANCHOR), inte kalendermånaden.</p>
        )}
        <div className="mt-2 h-2 w-full max-w-md rounded-full bg-muted-teal/20" role="progressbar" aria-valuenow={site.usedPct} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full ${site.usedPct >= 80 ? "bg-red-500" : "bg-seagrass"}`} style={{ width: `${site.usedPct}%` }} />
        </div>
        <p className="mt-2 text-xs text-dark-slate/50">Allt räknas här: projektens krediter, potterna och coachen. Krediter som beviljas ryms inom samma tak.</p>
      </section>

      <section className="mt-8" id="potter">
        <h2 className="text-sm font-semibold text-dark-slate/60 uppercase tracking-wide mb-3">Potterna den här månaden</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {pools.map((p) => (
            <div key={p.account} className="rounded-lg border border-muted-teal/40 bg-white p-5">
              <h3 className="font-semibold text-dark-slate">{POOL_TEXT[p.account].name}</h3>
              <p className="mt-1 text-xs text-dark-slate/60">{POOL_TEXT[p.account].what}</p>
              <p className="mt-3 text-sm text-dark-slate/80">
                {p.left} krediter kvar av {p.monthly + p.toppedUp}{p.toppedUp > 0 && <> ({p.monthly} för månaden och {p.toppedUp} påfyllt)</>}. {p.used} använda.
              </p>
              <div className="mt-2 h-2 w-full rounded-full bg-muted-teal/20" role="progressbar" aria-label={`${POOL_TEXT[p.account].name}, använt`} aria-valuenow={p.usedPct} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full ${p.usedPct >= 80 ? "bg-red-500" : "bg-seagrass"}`} style={{ width: `${p.usedPct}%` }} />
              </div>
              {p.left === 0 && <p className="mt-2 text-xs font-semibold text-red-700">Potten är tom, så det den betalar för är pausat resten av månaden.</p>}
              <form action={topUpPool.bind(null, p.account)} className="mt-3 flex items-end gap-2">
                <label className="text-xs text-dark-slate/70">
                  Fyll på med
                  <input name="credits" type="number" min={1} max={100000} defaultValue={500} className="mt-1 block w-24 rounded border border-muted-teal px-2 py-1 text-sm" />
                </label>
                <button type="submit" className="rounded bg-coral px-4 py-1.5 text-xs font-medium text-white hover:bg-watermelon">Fyll på</button>
              </form>
              <p className="mt-2 text-xs text-dark-slate/50">Påfyllningen gäller resten av den här månaden. Varje ny månad börjar potten om på {p.monthly}.</p>
            </div>
          ))}
        </div>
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
                  <SourceLine sources={sources[i]} />
                  <CreditEvidence evidence={evidence[i]} className="mt-2" />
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

      <BatchQueueSection />

      <UsageSection month={month} />
    </div>
  );
}
