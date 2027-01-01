"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown } from "lucide-react";
import type { Card, Columns } from "@/components/kanbanShared";
import { COLUMN_LABEL_KEYS } from "@/lib/kanbanColumns";
import { DISPLAY } from "./TaskRoomBar";
import { TaskRow } from "./TaskRow";

const ORDER: (keyof Columns)[] = ["TODO", "DOING", "REVIEW", "BACKLOG", "DONE"];

// Uppgifter as a list when the project is one place (#1073): one surface with
// thin lines. The cards, filters and rules are the board's own.
export default function TaskList({ columns, finishes, roomForCheck, canCheck, isFree, onOpen, onCheck, empty }: {
  columns: Columns;
  /** Ticking it takes it to Done; otherwise it goes to Review. */
  finishes: (card: Card) => boolean;
  /** Keeps the titles in line when some cards have no box to tick. */
  roomForCheck: boolean;
  canCheck: (c: Card) => boolean;
  isFree: (c: Card) => boolean;
  onOpen: (c: Card) => void;
  onCheck: (c: Card) => void;
  empty: ReactNode;
}) {
  const t = useTranslations("KanbanList");
  const tShared = useTranslations("KanbanShared");
  const [closed, setClosed] = useState<Record<string, boolean>>({ DONE: true });
  if (ORDER.every((k) => columns[k].length === 0)) return <>{empty}</>;
  return (
    <div className="grid gap-9 pb-4 pt-7 sm:px-2">
      {ORDER.filter((k) => columns[k].length > 0).map((key) => {
        const open = !closed[key];
        const id = `task-list-${key}`;
        return (
          <section key={key} aria-labelledby={`${id}-heading`}>
            <h2 id={`${id}-heading`} className="m-0">
              <button type="button" onClick={() => setClosed((c) => ({ ...c, [key]: open }))} aria-expanded={open} aria-controls={id} className={`${DISPLAY} flex min-h-11 w-full items-center gap-2.5 text-left text-[23px] leading-tight`}>
                {tShared(COLUMN_LABEL_KEYS[key] as "columnTodo")}
                <span className="font-sans text-[16px] font-normal text-dark-slate/75">{columns[key].length}</span>
                <ChevronDown aria-hidden className={`ml-auto h-5 w-5 ${open ? "rotate-180" : ""}`} />
              </button>
            </h2>
            {open && (
              <ul id={id} className="m-0 mt-1.5 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
                {columns[key].map((c) => {
                  const done = c.column === "DONE";
                  const label = t(done ? "reopen" : finishes(c) ? "markDone" : "sendToReview", { title: c.title });
                  return (
                    <TaskRow key={c.id} card={c} free={isFree(c)} names step onOpen={onOpen}>
                      {canCheck(c) ? (
                        <button type="button" onClick={() => onCheck(c)} aria-label={label} title={label} className="group/box -ml-2 grid h-11 w-11 shrink-0 place-items-center">
                          <span className={`grid h-7 w-7 place-items-center rounded-full border-2 ${done ? "border-[var(--c)] bg-[var(--c)] text-white" : "border-[#8B9891] text-transparent group-hover/box:border-[var(--c)] group-hover/box:text-[var(--c)]"}`}><Check aria-hidden className="h-4 w-4" strokeWidth={3} /></span>
                        </button>
                      ) : roomForCheck && <span aria-hidden className="-ml-2 w-11 shrink-0" />}
                    </TaskRow>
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
