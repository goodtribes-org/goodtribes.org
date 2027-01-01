"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Card, Columns } from "./kanbanShared";
import { COLUMN_LABEL_KEYS } from "@/lib/kanbanColumns";

// The list layout of Arbetet → Uppgifter in the three-column workspace
// (#840): the board's own filtered cards, grouped by column, inside the
// board (KanbanBoard layout="list"). So the list has the board's toolbar,
// filters, live updates and card panel, and nothing that only one of them
// can do. A row opens the card; the box sends it on (a member to Granskning,
// a lead to Klar, through the board's payout dialog).
const ORDER: (keyof Columns)[] = ["TODO", "DOING", "REVIEW", "BACKLOG", "DONE"];

function shortDate(d: Date | string | null | undefined, locale: string) {
  if (!d) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "short" });
}

export default function KanbanListBody({
  columns,
  finishes,
  canCheck,
  onOpenCard,
  onCheck,
  locale,
  emptyNote,
}: {
  columns: Columns;
  finishes: (card: Card) => boolean;
  canCheck: (card: Card) => boolean;
  onOpenCard: (card: Card) => void;
  onCheck: (card: Card) => void;
  locale: string;
  // Shown instead of the groups when the filters leave nothing.
  emptyNote?: string | null;
}) {
  const t = useTranslations("KanbanList");
  const tShared = useTranslations("KanbanShared");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ DONE: true });
  const total = ORDER.reduce((n, k) => n + columns[k].length, 0);

  if (total === 0 && emptyNote) {
    return <p className="rounded-xl border border-dashed border-dark-slate/20 px-4 py-6 text-center text-sm text-dark-slate/70">{emptyNote}</p>;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4 pb-6">
      {ORDER.map((key) => {
        const cards = columns[key];
        if (cards.length === 0) return null;
        const label = tShared(COLUMN_LABEL_KEYS[key]);
        const open = !collapsed[key];
        const listId = `task-list-${key}`;
        return (
          <section key={key} aria-labelledby={`${listId}-heading`}>
            <h3 id={`${listId}-heading`} className="m-0">
              <button
                type="button"
                onClick={() => setCollapsed((c) => ({ ...c, [key]: open }))}
                aria-expanded={open}
                aria-controls={listId}
                className="flex w-full items-center gap-2 py-1 text-left text-sm font-semibold text-dark-slate"
              >
                <span aria-hidden className={`text-dark-slate/50 transition-transform ${open ? "" : "-rotate-90"}`}>▾</span>
                {label}
                <span className="font-normal text-dark-slate/50">{cards.length}</span>
              </button>
            </h3>
            {open && (
              <ul id={listId} className="m-0 mt-1 flex list-none flex-col divide-y divide-[#E2E2E0] overflow-hidden rounded-xl border border-[#E2E2E0] bg-white p-0">
                {cards.map((c) => {
                  const done = c.column === "DONE";
                  const checkLabel = done ? t("reopen", { title: c.title }) : finishes(c) ? t("markDone", { title: c.title }) : t("sendToReview", { title: c.title });
                  const due = shortDate(c.dueDate, locale);
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                      {canCheck(c) ? (
                        <button
                          type="button"
                          onClick={() => onCheck(c)}
                          aria-label={checkLabel}
                          title={checkLabel}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${done ? "border-seagrass bg-seagrass text-white" : "border-dark-slate/30 hover:border-seagrass"}`}
                        >
                          {done && <span aria-hidden className="text-xs">✓</span>}
                        </button>
                      ) : (
                        <span aria-hidden className="h-5 w-5 shrink-0" />
                      )}
                      <button
                        type="button"
                        data-card-id={c.id}
                        onClick={() => onOpenCard(c)}
                        className="flex min-w-0 flex-1 flex-col items-start text-left"
                      >
                        <span className={`max-w-full truncate text-sm font-medium ${done ? "text-dark-slate/50 line-through" : "text-dark-slate"}`}>{c.title}</span>
                        <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-dark-slate/55">
                          {c.stepKey && <span>{tStep(c.stepKey as Parameters<typeof tStep>[0])}</span>}
                          {due && <span>{t("due", { date: due })}</span>}
                          {c.needsHelpAt && <span className="text-amber-700"><span aria-hidden>✋ </span>{t("needsHelp")}</span>}
                          {c.awaitingDecisionAt && <span className="text-sky-800"><span aria-hidden>⏸ </span>{t("awaiting")}</span>}
                        </span>
                      </button>
                      {c.assignee ? (
                        c.assignee.image ? (
                          <img src={c.assignee.image} alt={c.assignee.name ?? ""} title={c.assignee.name ?? ""} className="h-6 w-6 shrink-0 rounded-full object-cover" />
                        ) : (
                          <span title={c.assignee.name ?? ""} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-dry-sage text-[10px] font-semibold text-dark-slate">
                            {(c.assignee.name ?? "?").slice(0, 1)}
                          </span>
                        )
                      ) : (
                        <span className="shrink-0 text-[11px] text-dark-slate/45">{t("nobody")}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
