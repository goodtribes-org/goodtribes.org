import { Link } from "@/i18n/navigation";
import { DREAM_GATE_DAYS, getMetrics, type FunnelRow } from "@/lib/funnelMetrics";
import { pageVisitReport } from "@/lib/pageVisits";

export const dynamic = "force-dynamic";

const fmtWeek = (d: Date) => d.toLocaleDateString("sv-SE", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)} %` : "–");

const STEPS: { key: keyof Omit<FunnelRow, "week">; label: string }[] = [
  { key: "accounts", label: "Konto" },
  { key: "dreamed", label: "Skrivit en dröm" },
  { key: "openedTask", label: "Öppnat en första uppgift" },
  { key: "helped", label: "Hjälpt någon annan" },
  { key: "active30", label: "Aktiv efter 30 dagar" },
];

// From a dream to something real (beslut 6, #659), then the funnel (#292)
// and how many projects have several people active. Counted from the
// database, nothing tracked in the browser.
export default async function MetricsPage() {
  const [{ weeks, funnel, dreamToReality: d2r, twoActive, doors, pilotGate, events }, visits] = await Promise.all([getMetrics(), pageVisitReport(30)]);
  const visited = visits.rows.filter((r) => r.total > 0);
  const unvisited = visits.rows.filter((r) => r.total === 0);
  const maxVisits = Math.max(1, ...visited.map((r) => r.total));
  const now = twoActive[twoActive.length - 1];
  const before = twoActive[twoActive.length - 2];
  const max = Math.max(1, ...twoActive);
  const days = (n: number | null) => (n === null ? "–" : `${n} ${n === 1 ? "dag" : "dagar"}`);

  // Cohorts don't overlap, so the eight weeks add up. "Aktiv efter 30
  // dagar" only over the weeks where it can be known yet.
  const known = funnel.filter((r) => r.active30 !== null);
  const total = {
    accounts: funnel.reduce((s, r) => s + r.accounts, 0),
    dreamed: funnel.reduce((s, r) => s + r.dreamed, 0),
    openedTask: funnel.reduce((s, r) => s + r.openedTask, 0),
    helped: funnel.reduce((s, r) => s + r.helped, 0),
  };
  const knownAccounts = known.reduce((s, r) => s + r.accounts, 0);
  const knownActive = known.reduce((s, r) => s + (r.active30 ?? 0), 0);

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-dark-slate">Mätetal</h1>
        <p className="mt-1 text-sm text-dark-slate/60">
          Går drömmar att förverkliga här, ensam, med andra eller med AI? Räknat ur databasen. GoodTribes egna konton och borttagna projekt räknas inte.
        </p>
      </div>

      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Från dröm till verklighet</h2>
        <p className="mt-1 text-sm text-dark-slate/70">Räknat från att projektet skapades, över {d2r.projects} projekt.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg bg-muted-teal/10 p-4">
            <p className="text-xs font-medium text-dark-slate/60">Till &quot;fortsätt&quot; vid Drömfasens grind</p>
            <p className="mt-1 text-4xl font-bold text-coral">{days(d2r.gate.medianDays)}</p>
            <p className="mt-1 text-xs text-dark-slate/60">
              median · {d2r.gate.reached} projekt har kommit dit ·{" "}
              {d2r.gate.knowable
                ? <>{pct(d2r.gate.withinDays, d2r.gate.knowable)} inom {DREAM_GATE_DAYS} dagar ({d2r.gate.withinDays} av {d2r.gate.knowable} som är minst {DREAM_GATE_DAYS} dagar gamla)</>
                : <>andelen inom {DREAM_GATE_DAYS} dagar syns när projekten är {DREAM_GATE_DAYS} dagar gamla</>}
            </p>
          </div>
          <div className="rounded-lg bg-muted-teal/10 p-4">
            <p className="text-xs font-medium text-dark-slate/60">Till första verifierade rapporten om levererad impact</p>
            <p className="mt-1 text-4xl font-bold text-coral">{days(d2r.impact.medianDays)}</p>
            <p className="mt-1 text-xs text-dark-slate/60">median · {d2r.impact.reached} projekt har en verifierad rapport</p>
          </div>
        </div>
      </section>

      {/* Dörrarna (#707): page views per week, not people (beslut 5). */}
      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Dörrarna</h2>
        <p className="mt-1 text-sm text-dark-slate/70">
          Hittar folk in? Per vecka: hur ofta startsidan visades, och hur ofta någon började på en dröm i drömrutan, öppnade Drömguiden eller tittade på de öppna uppgifterna. Procent av startsidans visningar. Det är visningar, inte personer: utan cookies går två besök av samma person inte att skilja åt. Räknas sedan besöksräkningen startade.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-dark-slate/50">
                <th className="py-2 pr-3 font-medium">Vecka</th>
                <th className="py-2 pr-3 font-medium">Startsidan</th>
                <th className="py-2 pr-3 font-medium">Började i drömrutan</th>
                <th className="py-2 pr-3 font-medium">Drömguiden</th>
                <th className="py-2 pr-3 font-medium">Öppna uppgifter</th>
              </tr>
            </thead>
            <tbody>
              {[...doors].reverse().map((r) => (
                <tr key={r.week.toISOString()} className="border-t border-muted-teal/20">
                  <td className="py-2 pr-3 text-dark-slate/70">{fmtWeek(r.week)}</td>
                  <td className="py-2 pr-3 font-semibold text-dark-slate">{r.start}</td>
                  {(["dreamBox", "guide", "tasks"] as const).map((k) => (
                    <td key={k} className="py-2 pr-3">
                      <span className="font-semibold text-dark-slate">{r[k]}</span>
                      <span className="ml-1 text-xs text-dark-slate/50">{pct(r[k], r.start)}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Uppstart och Lansering: does the solution work? (#707) */}
      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Pilotdata vid Lanseringsgrinden</h2>
        <p className="mt-1 text-sm text-dark-slate/70">
          Fungerar lösningen? Av projekten som har fattat ett beslut vid Lanseringsgrinden: hur många som har minst ett framgångskriterium med utfall. Läst ur pilotutvärderingen som den ser ut nu.
        </p>
        <p className="mt-3 text-4xl font-bold text-coral">{pilotGate.decided ? pct(pilotGate.withData, pilotGate.decided) : "–"}</p>
        <p className="mt-1 text-xs text-dark-slate/60">
          {pilotGate.decided ? <>{pilotGate.withData} av {pilotGate.decided} projekt</> : <>Inget projekt har fattat beslut vid Lanseringsgrinden än.</>}
        </p>
      </section>

      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Projekt med flera aktiva</h2>
        <p className="mt-1 text-sm text-dark-slate/70">Publicerade projekt där minst två personer var aktiva under veckan (aktivitetsloggen, projektchatten, anmälningar till första uppgifter), de senaste {weeks.length} veckorna (måndag–söndag, UTC). Ett mått för Etablera och Skala, inte ett mål för varje projekt.</p>
        <div className="mt-4 flex items-end gap-6">
          <div>
            <p className="text-5xl font-bold text-coral">{now}</p>
            <p className="text-xs text-dark-slate/60">den här veckan · förra veckan {before}</p>
          </div>
          <div className="flex h-24 flex-1 items-end gap-2" aria-label="Projekt med flera aktiva per vecka">
            {twoActive.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-semibold text-dark-slate/70">{n}</span>
                <div className={`w-full rounded-t ${i === twoActive.length - 1 ? "bg-coral" : "bg-dark-slate/25"}`} style={{ height: `${Math.max(4, (n / max) * 64)}px` }} />
                <span className="text-[10px] text-dark-slate/50">{fmtWeek(weeks[i])}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Tratten</h2>
        <p className="mt-1 text-sm text-dark-slate/70">
          Per vecka man skapade sitt konto: hur många som sedan har tagit varje steg. Procent av kontona samma vecka. &quot;Aktiv efter 30 dagar&quot; = något gjort i ett projekt dag 30–60, och syns först när veckan är 60 dagar gammal.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-dark-slate/50">
                <th className="py-2 pr-3 font-medium">Vecka</th>
                {STEPS.map((s) => <th key={s.key} className="py-2 pr-3 font-medium">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...funnel].reverse().map((r) => (
                <tr key={r.week.toISOString()} className="border-t border-muted-teal/20">
                  <td className="py-2 pr-3 text-dark-slate/70">{fmtWeek(r.week)}</td>
                  {STEPS.map((s) => {
                    const v = r[s.key] as number | null;
                    return (
                      <td key={s.key} className="py-2 pr-3">
                        {v === null ? <span className="text-dark-slate/30">ännu inte</span> : (
                          <>
                            <span className="font-semibold text-dark-slate">{v}</span>
                            {s.key !== "accounts" && <span className="ml-1 text-xs text-dark-slate/50">{pct(v, r.accounts)}</span>}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t-2 border-dark-slate/20 font-semibold">
                <td className="py-2 pr-3 text-dark-slate">Totalt</td>
                <td className="py-2 pr-3 text-dark-slate">{total.accounts}</td>
                {(["dreamed", "openedTask", "helped"] as const).map((k) => (
                  <td key={k} className="py-2 pr-3 text-dark-slate">{total[k]}<span className="ml-1 text-xs font-normal text-dark-slate/50">{pct(total[k], total.accounts)}</span></td>
                ))}
                <td className="py-2 pr-3 text-dark-slate">
                  {known.length ? <>{knownActive}<span className="ml-1 text-xs font-normal text-dark-slate/50">{pct(knownActive, knownAccounts)}</span></> : <span className="font-normal text-dark-slate/30">ännu inte</span>}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Event</h2>
        {events.length ? (
          <ul className="mt-3 space-y-3">
            {events.map((e) => (
              <li key={e.code} className="flex flex-wrap items-center justify-between gap-3 border-t border-muted-teal/20 pt-3 first:border-0 first:pt-0">
                <div>
                  <p className="font-semibold text-dark-slate">{e.title}</p>
                  <p className="text-xs text-dark-slate/60">
                    /e/{e.code}
                    {e.startsAt && ` · ${e.startsAt.toLocaleString("sv-SE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Stockholm" })}`}
                    {" · "}<Link href={`/e/${e.code}/skarm`} className="underline">storskärmen</Link>
                  </p>
                </div>
                <p className="text-sm text-dark-slate/80">
                  <b>{e.people}</b> deltagare · <b>{e.dreams}</b> drömmar · <b>{e.firstTasks}</b> öppnade uppgifter · <b>{e.helped}</b> hjälpte någon
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-dark-slate/60">Inga event än. Lägg upp ett under <Link href="/site-admin/events" className="underline">Event</Link>.</p>
        )}
      </section>

      {/* Besök per sida och dag (beslut 5, #683): page patterns, no cookies or personal data. */}
      <section className="rounded-xl border border-muted-teal/30 bg-white p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-dark-slate/50">Besök per sida, senaste 30 dagarna</h2>
        <p className="mt-1 text-xs text-dark-slate/60">
          Räknat per sidmönster och dag sedan {fmtWeek(visits.since)}, utan cookies och utan personuppgifter. Botar räknas inte. {visits.total} besök på {visited.length} sidor.
        </p>
        {visited.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-dark-slate/50">
                  <th className="py-1 pr-3 font-medium">Sida</th>
                  <th className="py-1 pr-3 font-medium">Besök</th>
                  <th className="py-1 pr-3 font-medium">Dagar med besök</th>
                  <th className="py-1 font-medium">Senast</th>
                </tr>
              </thead>
              <tbody>
                {visited.map((r) => (
                  <tr key={r.page} className="border-t border-muted-teal/20">
                    <td className="py-1.5 pr-3 font-mono text-xs text-dark-slate/80">{r.page}</td>
                    <td className="py-1.5 pr-3">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-2 rounded bg-seagrass/60" style={{ width: `${Math.max(4, Math.round((r.total / maxVisits) * 120))}px` }} aria-hidden />
                        {r.total}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3">{r.days}</td>
                    <td className="py-1.5 text-dark-slate/60">{r.last ? fmtWeek(r.last) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-dark-slate/60">Inga besök räknade än.</p>
        )}
        {unvisited.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold text-dark-slate">{unvisited.length} sidor utan besök</summary>
            <ul className="mt-2 columns-2 gap-6 text-xs text-dark-slate/70 sm:columns-3">
              {unvisited.map((r) => <li key={r.page} className="font-mono">{r.page}</li>)}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
