import { Link } from "@/i18n/navigation";
import { latestCostWatch, costWatchSetup } from "@/lib/aiCostWatch";
import { COST_WATCH_ACTION_FLAG, usd, type CostProvider, type CostWatchActionKey, type DayCheck, type ProviderResult } from "@/lib/costWatchRules";
import { runCostWatchNow } from "./actions";

// Kostnadsvakten (#734): the latest run of the daily check of what Anthropic
// and Azure really charged against the AiCall log. Admin-only, hardcoded
// Swedish like the rest of site-admin. In dollars, unlike the rest of the
// page, because this compares the providers' invoices, which are in dollars.

const ACTION: Record<CostWatchActionKey, string> = {
  "background-brake": "Nödbromsen för bakgrunds-AI",
  "azure-off": "Stoppet för Azure",
};

const NAME: Record<CostProvider, string> = { anthropic: "Claude API (Anthropic)", azure: "Azure (Microsofts kredit)" };
const CAP: Record<CostProvider, string> = { anthropic: "Claude-taket", azure: "Azures månadstak" };
const STATUS: Record<DayCheck["status"], { text: string; cls: string }> = {
  ok: { text: "Stämmer", cls: "text-seagrass" },
  differs: { text: "Skiljer sig", cls: "text-amber-700 font-semibold" },
  unlogged: { text: "Ej loggad kostnad", cls: "text-red-700 font-semibold" },
  small: { text: "För litet att jämföra", cls: "text-dark-slate/50" },
  no_data: { text: "Ingen siffra än", cls: "text-dark-slate/50" },
  currency: { text: "Annan valuta", cls: "text-amber-700" },
};

function Provider({ p }: { p: ProviderResult }) {
  if (!p.setup.configured) {
    return (
      <div className="rounded-lg border border-muted-teal/40 bg-white p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-dark-slate/60">{NAME[p.provider]}</h3>
        <p className="mt-2 text-sm text-dark-slate/70">Inte uppsatt. Saknas: {p.setup.missing.map((m) => <code key={m} className="mr-1 text-xs">{m}</code>)}</p>
        <p className="mt-1 text-xs text-dark-slate/50">Prognos från vår egen logg: {usd(p.forecastMicroUsd)}{p.capMicroUsd !== null && <> av {CAP[p.provider]} {usd(p.capMicroUsd)}</>}.</p>
      </div>
    );
  }
  const days = p.checks.filter((c) => c.actualMicroUsd !== null || c.loggedMicroUsd > 0 || c.foreign).slice().reverse();
  return (
    <div className="rounded-lg border border-muted-teal/40 bg-white p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-dark-slate/60">{NAME[p.provider]}</h3>
      <p className={`mt-2 text-sm ${p.overCap ? "font-semibold text-red-700" : "text-dark-slate/80"}`}>
        {p.period ? <>Prognos för kreditperioden (till {new Date(p.period.end).toLocaleDateString("sv-SE", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" })})</> : "Prognos för månaden"}: {usd(p.forecastMicroUsd)}{p.capMicroUsd !== null && <> av {CAP[p.provider]} {usd(p.capMicroUsd)}</>}.
        {p.factor > 1 && <span className="font-normal text-dark-slate/60"> Uppräknad × {p.factor.toLocaleString("sv-SE")}, eftersom leverantören tagit mer än loggen visar.</span>}
      </p>
      {p.fetchError && <p className="mt-1 text-xs text-red-700">Kunde inte hämta leverantörens siffror: {p.fetchError}</p>}
      {days.length === 0 ? (
        <p className="mt-2 text-sm text-dark-slate/40">Ingen kostnad i perioden.</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-dark-slate/50">
              <th className="font-normal py-1">Dag (UTC)</th>
              <th className="font-normal py-1 pl-3 text-right">Leverantören</th>
              <th className="font-normal py-1 pl-3 text-right">Vår logg</th>
              <th className="font-normal py-1 pl-3"></th>
            </tr>
          </thead>
          <tbody>
            {days.map((c) => (
              <tr key={c.day} className="border-t border-muted-teal/20">
                <td className="py-1 pr-2 whitespace-nowrap text-dark-slate/70">{c.day}</td>
                <td className="py-1 pl-3 text-right tabular-nums text-dark-slate">
                  {c.actualMicroUsd !== null ? usd(c.actualMicroUsd) : c.foreign ? `${c.foreign.amount.toFixed(2)} ${c.foreign.currency}` : "–"}
                </td>
                <td className="py-1 pl-3 text-right tabular-nums text-dark-slate/70">{usd(c.loggedMicroUsd)}</td>
                <td className={`py-1 pl-3 text-xs ${STATUS[c.status].cls}`}>
                  {STATUS[c.status].text}
                  {c.diffPct !== null && c.status === "differs" && <> ({c.diffPct > 0 ? "+" : ""}{c.diffPct} %)</>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default async function CostWatchSection() {
  const run = await latestCostWatch();
  const setup = costWatchSetup();
  return (
    <div className="mt-6" id="kostnadsvakt">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-dark-slate">Kostnadsvakten: leverantörernas siffror mot vår logg</h3>
        <form action={runCostWatchNow}>
          <button type="submit" className="rounded border border-muted-teal px-3 py-1 text-xs text-dark-slate hover:bg-muted-teal/10">Kör vakten nu</button>
        </form>
      </div>
      <p className="mt-1 text-xs text-dark-slate/50">
        Analytikern jämför en gång om dygnet vad Anthropic och Azure verkligen tagit betalt med vad vår logg räknat fram, och meddelar site-admins vid mer än 15 % skillnad, kostnad vi inte loggat eller en prognos över taket. Vid fara slår vakten själv på ett stopp: nödbromsen för bakgrunds-AI (Claude) eller stoppet för Azure (allt går då till Claude). Den slår aldrig av något, det gör en site-admin under Feature flags. Vakten gör inga AI-anrop. Leverantörerna visar en dag först när den är slut, ibland med ett dygns fördröjning. I dollar här, eftersom fakturorna är i dollar.
      </p>
      {!run ? (
        <p className="mt-3 text-sm text-dark-slate/40">
          Vakten har inte körts än.{" "}
          {!setup.anthropic.configured && !setup.azure.configured && "Varken Anthropics admin-nyckel eller Azures tjänstehuvudman är uppsatt."}
        </p>
      ) : (
        <>
          <p className="mt-2 text-xs text-dark-slate/60">
            Senast körd {new Date(run.ranAt).toLocaleString("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" })}.
          </p>
          {run.alerts.length > 0 && (
            <div className={`mt-3 rounded-lg border p-4 text-sm text-dark-slate ${run.alerts.some((a) => a.danger) ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
              <ul className="list-disc pl-5">
                {run.alerts.map((a) => <li key={a.key}>{a.text}</li>)}
              </ul>
              {run.actionsTaken && run.actionsTaken.length > 0 && (
                <>
                  <p className="mt-2 font-semibold">Vakten slog på</p>
                  <ul className="list-disc pl-5">
                    {run.actionsTaken.map((k) => (
                      <li key={k}>
                        {ACTION[k]} (<code className="text-xs">{COST_WATCH_ACTION_FLAG[k]}</code>). Slå av den under{" "}
                        <Link href="/site-admin/feature-flags" className="underline">Feature flags</Link> när kostnaden är förstådd.
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {run.actionsFailed && run.actionsFailed.length > 0 && (
                <>
                  <p className="mt-2 font-semibold text-red-700">Vakten kunde inte slå på, gör det själv</p>
                  <ul className="list-disc pl-5">
                    {run.actionsFailed.map((k) => <li key={k}>{ACTION[k]} (<code className="text-xs">{COST_WATCH_ACTION_FLAG[k]}</code>)</li>)}
                  </ul>
                </>
              )}
              {!run.actionsTaken && run.suggestions.length > 0 && (
                <>
                  <p className="mt-2 font-semibold">Förslag</p>
                  <ul className="list-disc pl-5">
                    {run.suggestions.map((s) => <li key={s.key}>{s.text}</li>)}
                  </ul>
                </>
              )}
            </div>
          )}
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {run.providers.map((p) => <Provider key={p.provider} p={p} />)}
          </div>
        </>
      )}
    </div>
  );
}
