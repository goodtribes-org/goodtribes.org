import { getTranslations } from "next-intl/server";
import { getMyTasks } from "@/lib/myGoodTribes";
import { getWaitingOnMe } from "@/lib/waitingOnMe";
import type { WaitingKind, WaitingRow } from "@/lib/waitingOnMeRules";
import { Panel, Empty, Row } from "./parts";
import { Link } from "@/i18n/navigation";
import ReturnToRow from "./ReturnToRow";

const COLUMN_KEY: Record<string, string> = { BACKLOG: "columnBacklog", TODO: "columnTodo", DOING: "columnDoing", REVIEW: "columnReview" };

// all: every assigned card (?alla=1), not just the first 50 (Codex, #840).
const FIRST = 50;
const ALL = 1000;

export default async function TasksTab({ userId, email, locale, all = false }: { userId: string; email?: string | null; locale: string; all?: boolean }) {
  const t = await getTranslations({ locale, namespace: "MyGoodTribes" });
  const tCol = await getTranslations({ locale, namespace: "KanbanShared" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const tStep = await getTranslations({ locale, namespace: "ProjectPhaseChecklist" });
  // L3a (#762): which phase and step the card is work for, the same words as Resan.
  const where = (c: { phase: string | null; stepKey: string | null }) =>
    [c.phase ? tPhase(c.phase as Parameters<typeof tPhase>[0]) : null, c.stepKey && tStep.has(c.stepKey as Parameters<typeof tStep>[0]) ? tStep(c.stepKey as Parameters<typeof tStep>[0]) : null].filter(Boolean).join(" · ");
  const dateFmt = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  const now = Date.now();
  const [{ cards, todos, cardTotal }, waiting] = await Promise.all([getMyTasks(userId, all ? ALL : FIRST), getWaitingOnMe(userId, email, new Date(), { all })]);
  // Links into a project carry where they came from, so the board can offer
  // "Tillbaka till mina uppgifter", to the same expanded list (#840).
  // Waiting cards counted but not listed (the list stops at 50 without "alla").
  const shownAwaiting = waiting.decide.filter((r) => r.kind === "awaiting" || r.kind === "answered").length;
  const awaitingHidden = all ? 0 : Math.max(0, (waiting.byKind.awaiting ?? 0) + (waiting.byKind.answered ?? 0) - shownAwaiting);
  const from = (href: string) => `${href}${href.includes("?") ? "&" : "?"}fran=${all ? "mitt-alla" : "mitt"}`;
  const tw = await getTranslations({ locale, namespace: "WaitingOnMe" });
  // "2 · En granskning och en förfrågan": the one number, and what it is.
  const kinds = (Object.entries(waiting.byKind) as [WaitingKind, number][]).map(([k, n]) => tw(`count.${k}`, { count: n }));
  const summary = kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} ${tw("and")} ${kinds.at(-1)}` : (kinds[0] ?? "");
  const rowTitle = (r: WaitingRow) => tw(`row.${r.kind}`, { title: r.title, project: r.project, count: r.count ?? 1 });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ReturnToRow />
      {/* Väntar på mig (#776): first, across the width; hidden when nothing waits. */}
      {waiting.total > 0 && (
        <div className="lg:col-span-2">
          <Panel title={tw("title")}>
            <p className="m-0 text-sm text-dark-slate/75">
              <strong className="text-dark-slate">{waiting.total}</strong> · {summary.charAt(0).toUpperCase() + summary.slice(1)}
            </p>
            {waiting.decide.length > 0 && (
              <div>
                <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-dark-slate/60">{tw("decideHeading")}</h3>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {waiting.decide.map((r) => (
                    <Row key={r.key} href={from(r.href)} title={rowTitle(r)} dot="#C2410C" meta={r.project} />
                  ))}
                </ul>
                {/* Cards waiting for a decision past the first ones (#847): all reachable. */}
                {awaitingHidden > 0 && (
                  <Link href="/my-goodtribes?tab=tasks&alla=1" scroll={false} className="mt-2 inline-flex text-sm font-semibold text-seagrass hover:underline">
                    {t("showAllTasks", { count: awaitingHidden })}
                  </Link>
                )}
              </div>
            )}
            {waiting.request.length > 0 && (
              <div>
                <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-dark-slate/60">{tw("requestHeading")}</h3>
                <p className="m-0 mb-1 text-xs text-dark-slate/60">{tw("requestNote")}</p>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {waiting.request.map((r) => (
                    <Row key={r.key} href={r.href} title={rowTitle(r)} dot="#12486C" />
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        </div>
      )}
      <Panel title={t("assignedTitle", { count: cardTotal })}>
        {cards.length === 0 ? (
          <Empty>{t("assignedEmpty")}</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {cards.map((c) => {
              const overdue = !!c.dueDate && c.dueDate.getTime() < now;
              return (
                <Row
                  key={c.id}
                  anchorId={`kort-${c.id}`}
                  href={from(`/projects/${c.project.slug}/tasks?card=${c.id}`)}
                  title={c.title}
                  dot={overdue ? "#B42318" : "#2F7D3A"}
                  meta={
                    <>
                      {c.project.title}{where(c) && <> · {where(c)}</>} · {COLUMN_KEY[c.column] ? tCol(COLUMN_KEY[c.column]) : c.column}
                      {c.dueDate && <> · {overdue ? t("overdueSince", { date: dateFmt.format(c.dueDate) }) : t("due", { date: dateFmt.format(c.dueDate) })}</>}
                    </>
                  }
                />
              );
            })}
          </ul>
        )}
        {/* The rest, all reachable (Codex, #840): how many are left. */}
        {cardTotal > cards.length && (
          <Link href="/my-goodtribes?tab=tasks&alla=1" scroll={false} className="mt-2 inline-flex text-sm font-semibold text-seagrass hover:underline">
            {t("showAllTasks", { count: cardTotal - cards.length })}
          </Link>
        )}
      </Panel>
      <Panel title={t("todosTitle", { count: todos.length })}>
        {todos.length === 0 ? (
          <Empty>{t("todosEmpty")}</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {todos.map((i) => (
              <Row
                key={i.id}
                href={`/projects/${i.project.slug}/calendar`}
                title={i.title}
                dot="#12486C"
                meta={<>{i.project.title}{i.dueDate && <> · {t("due", { date: dateFmt.format(i.dueDate) })}</>}</>}
              />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
