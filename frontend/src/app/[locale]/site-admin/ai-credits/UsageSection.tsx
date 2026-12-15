import { Link } from "@/i18n/navigation";
import { AI_TASKS, isAiTaskKey } from "@/lib/aiTasks";
import CostWatchSection from "./CostWatchSection";
import { formatCredits, loadAiUsageReport, parseMonth, shiftMonth, type UsageGroup } from "@/lib/aiUsageReport";

// Förbrukningen (AI-motorns plan steg 3, #499): one month of the AiCall log.
// Admin-only, hardcoded Swedish like the rest of site-admin, credits only.

const INITIATOR: Record<string, string> = { USER: "En person", BACKGROUND: "Bakgrundsjobb", AGENT: "Agent" };
const CHARGED_TO: Record<string, string> = { project: "Projektets krediter", "intro-pool": "Introduktionspotten", "platform-pool": "Plattformspotten", coach: "Coachens budget (före december 2026)", site: "Bara sajttaket", "–": "Inget (misslyckade anrop)" };
const BLOCK_REASON: Record<string, string> = {
  not_configured: "AI avstängd eller pausad",
  mode: "Läget tillåter inte",
  rate_limited: "Personens gräns per timme",
  budget_exceeded: "Krediterna eller potten slut",
  daily_limit: "Dagsgränsen för coachen",
  person_share: "Personens andel av projektet",
  background_share: "Bakgrundens andel av projektet",
  intro_person_month: "Personens del av introduktionen",
};
const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

function Table({ title, rows, label }: { title: string; rows: UsageGroup[]; label?: (key: string) => React.ReactNode }) {
  return (
    <div className="rounded-lg border border-muted-teal/40 bg-white p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-dark-slate/60">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-dark-slate/40">Inget den här månaden.</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-dark-slate/50">
              <th className="font-normal py-1"></th>
              <th className="font-normal py-1 pl-3 text-right">Anrop</th>
              <th className="font-normal py-1 pl-3 text-right">Krediter</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 12).map((g) => (
              <tr key={g.key} className="border-t border-muted-teal/20">
                <td className="py-1 pr-2 text-dark-slate">{label ? label(g.key) : g.key}</td>
                <td className="py-1 pl-3 text-right tabular-nums text-dark-slate/70">{g.calls}</td>
                <td className="py-1 pl-3 text-right tabular-nums text-dark-slate">{formatCredits(g.costMicroUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 12 && <p className="mt-1 text-xs text-dark-slate/40">… och {rows.length - 12} till</p>}
    </div>
  );
}

export default async function UsageSection({ month: rawMonth }: { month?: string }) {
  const month = parseMonth(rawMonth);
  const { report, top, projects, users } = await loadAiUsageReport(month.from, month.to);
  const project = (id: string) => {
    const p = projects.get(id);
    if (!p) return id === "–" ? <span className="text-dark-slate/50">Utan projekt</span> : id;
    return <Link href={`/projects/${p.slug}`} className="hover:underline">{p.title}</Link>;
  };
  const person = (id: string) => (id === "–" ? <span className="text-dark-slate/50">Ingen person</span> : users.get(id) ?? id);
  const task = (key: string) => (
    <span title={isAiTaskKey(key) ? AI_TASKS[key].category : undefined}>
      <code className="text-xs">{key}</code>
    </span>
  );
  const thisMonth = parseMonth(undefined).key;

  return (
    <section className="mt-8" id="forbrukning">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-dark-slate/60 uppercase tracking-wide">Förbrukning, {monthLabel(month.key)}</h2>
        <nav className="flex gap-3 text-xs">
          <Link href={`/site-admin/ai-credits?month=${shiftMonth(month.key, -1)}#forbrukning`} className="text-coral hover:underline">← {monthLabel(shiftMonth(month.key, -1))}</Link>
          {month.key !== thisMonth && (
            <Link href={`/site-admin/ai-credits?month=${shiftMonth(month.key, 1)}#forbrukning`} className="text-coral hover:underline">{monthLabel(shiftMonth(month.key, 1))} →</Link>
          )}
        </nav>
      </div>
      <p className="mt-1 text-sm text-dark-slate/70">
        {report.calls} anrop för {formatCredits(report.costMicroUsd)} krediter. {report.failed > 0 && <>{report.failed} misslyckades. </>}
        {report.blocked} förfrågningar stoppades innan något anrop gjordes.
      </p>
      <p className="mt-1 text-xs text-dark-slate/50">Loggen började den 6 december 2026, så tidigare månader är tomma. Prompter och svar sparas aldrig.</p>

      {(report.outlierPeople.length > 0 || report.outlierProjects.length > 0) && (
        <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-dark-slate">
          <p className="font-semibold">Sticker ut (mer än tre gånger medianen)</p>
          <ul className="mt-1 list-disc pl-5">
            {report.outlierProjects.map((o) => (
              <li key={`p-${o.key}`}>Projektet {project(o.key)}: {formatCredits(o.costMicroUsd)} krediter, {o.timesMedian.toLocaleString("sv-SE")} × medianen</li>
            ))}
            {report.outlierPeople.map((o) => (
              <li key={`u-${o.key}`}>{person(o.key)}: {formatCredits(o.costMicroUsd)} krediter, {o.timesMedian.toLocaleString("sv-SE")} × medianen</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Table title="Per projekt" rows={report.byProject} label={project} />
        <div className="rounded-lg border border-muted-teal/40 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-dark-slate/60">Per person i projekt</h3>
          {report.byPersonInProject.length === 0 ? (
            <p className="mt-2 text-sm text-dark-slate/40">Inget den här månaden.</p>
          ) : (
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-dark-slate/50">
                  <th className="font-normal py-1"></th>
                  <th className="font-normal py-1 pl-3 text-right">Anrop</th>
                  <th className="font-normal py-1 pl-3 text-right">Krediter</th>
                </tr>
              </thead>
              <tbody>
                {report.byPersonInProject.slice(0, 12).map((p) => (
                  <tr key={`${p.projectId}:${p.userId}`} className="border-t border-muted-teal/20">
                    <td className="py-1 pr-2 text-dark-slate">{person(p.userId)} <span className="text-dark-slate/50">i</span> {project(p.projectId)}</td>
                    <td className="py-1 pl-3 text-right tabular-nums text-dark-slate/70">{p.calls}</td>
                    <td className="py-1 pl-3 text-right tabular-nums text-dark-slate">{formatCredits(p.costMicroUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Table title="Per uppgift" rows={report.byTask} label={task} />
        <Table title="Per modell" rows={report.byModel} />
        <Table title="Vem som startade" rows={report.byInitiator} label={(k) => INITIATOR[k] ?? k} />
        <Table title="Vad som debiterades" rows={report.byChargedTo} label={(k) => CHARGED_TO[k] ?? k} />
        <Table title="Stoppade förfrågningar" rows={report.blockedByReason} label={(k) => BLOCK_REASON[k] ?? k} />
      </div>

      <div className="mt-4 rounded-lg border border-muted-teal/40 bg-white p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-dark-slate/60">De 10 dyraste anropen</h3>
        {top.length === 0 ? (
          <p className="mt-2 text-sm text-dark-slate/40">Inget den här månaden.</p>
        ) : (
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-dark-slate/50">
                <th className="font-normal py-1">När</th>
                <th className="font-normal py-1">Uppgift</th>
                <th className="font-normal py-1">Projekt</th>
                <th className="font-normal py-1 text-right">Tokens in/ut</th>
                <th className="font-normal py-1 pl-3 text-right">Krediter</th>
              </tr>
            </thead>
            <tbody>
              {top.map((c) => (
                <tr key={c.id} className="border-t border-muted-teal/20">
                  <td className="py-1 pr-2 whitespace-nowrap text-dark-slate/70">{c.createdAt.toLocaleString("sv-SE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" })}</td>
                  <td className="py-1 pr-2">{task(c.task)}{c.webSearches > 0 && <span className="text-xs text-dark-slate/50"> · {c.webSearches} sökningar</span>}</td>
                  <td className="py-1 pr-2">{c.projectId ? project(c.projectId) : <span className="text-dark-slate/50">Utan projekt</span>}</td>
                  <td className="py-1 pl-3 text-right tabular-nums text-dark-slate/70">{c.inputTokens.toLocaleString("sv-SE")} / {c.outputTokens.toLocaleString("sv-SE")}</td>
                  <td className="py-1 pl-3 text-right tabular-nums text-dark-slate">{formatCredits(c.costMicroUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <CostWatchSection />
    </section>
  );
}
