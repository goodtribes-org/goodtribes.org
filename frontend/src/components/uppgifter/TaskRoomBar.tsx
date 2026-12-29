"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, HandHelping, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { CATEGORY_META, PRIORITY_LABEL_KEYS, PRIORITY_META, type Member } from "@/components/kanbanShared";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import type { TaskScope } from "@/lib/taskScope";

export const DISPLAY = `${newHomeDisplayFont.className} font-semibold tracking-[-.01em] text-dark-slate`;
export const MAIN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#D14F00] px-5 text-[16px] font-bold text-white hover:bg-[#B84500]";
export const LIGHT = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-[15px] font-semibold text-dark-slate ring-1 ring-dark-slate/20 hover:bg-[var(--t)]";
const FIELD = "min-h-11 w-full min-w-0 rounded-full border border-[#8B9891] bg-white px-4 text-[15px] text-dark-slate";

/** Lista | Tavla. */
export function ViewSwitch({ view, onView }: { view: "list" | "board"; onView: (v: "list" | "board") => void }) {
  const t = useTranslations("TasksPage");
  return (
    <div role="group" aria-label={t("viewLabel")} className="flex shrink-0 rounded-full p-1 ring-1 ring-dark-slate/20">
      {(["list", "board"] as const).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => onView(v)} className={`min-h-9 rounded-full px-4 text-[15px] font-semibold ${view === v ? "bg-[var(--t)] text-[var(--c)]" : "text-dark-slate/75 hover:text-dark-slate"}`}>
          {t(v === "list" ? "listLabel" : "boardLabel")}
        </button>
      ))}
    </div>
  );
}

export type TaskFilters = { query: string; category: string; priority: string; assignee: string };

// The top of Uppgifter when the project is one place (#1073): what the room
// is, a new task, whose tasks to show, and the rest of the choices put away.
export default function TaskRoomBar({ intro, view, scope, scopes, onScope, onNew, filters, onFilters, members, help, step, lanes }: {
  intro: string;
  view: ReactNode;
  scope: TaskScope;
  scopes: { key: TaskScope; count: number }[];
  onScope: (s: TaskScope) => void;
  /** Missing = may not add here. */
  onNew?: () => void;
  filters: TaskFilters;
  onFilters: (f: Partial<TaskFilters>) => void;
  members: Member[];
  help: { on: boolean; count: number; toggle: () => void };
  step: { label: string; clear: () => void } | null;
  /** Only the board can be split by area. */
  lanes: { on: boolean; toggle: () => void } | null;
}) {
  const t = useTranslations("OnePlace.tasks");
  const tBoard = useTranslations("KanbanBoard");
  const tShared = useTranslations("KanbanShared");
  const [open, setOpen] = useState(false);
  const chosen = [filters.category, filters.priority, filters.assignee].filter(Boolean).length;

  return (
    <header className="pt-3 sm:px-2 sm:pt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className={`${DISPLAY} mr-auto text-[30px] leading-[1.08] sm:text-[34px]`}>{t("title")}</h1>
        {view}
        {onNew && <button type="button" onClick={onNew} className={MAIN}><Plus aria-hidden className="h-5 w-5" />{t("new")}</button>}
      </div>
      <p className="mt-1.5 max-w-[62ch] text-[17px] leading-relaxed text-dark-slate/85">{intro}</p>

      <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-dark-slate/15">
        <div role="group" aria-label={tBoard("scopeLabel")} className="-mb-px mr-auto flex gap-6">
          {scopes.map(({ key, count }) => (
            <button key={key} type="button" aria-pressed={scope === key} onClick={() => onScope(key)} className={`min-h-12 border-b-[3px] text-[17px] font-semibold ${scope === key ? "border-[var(--c)] text-[var(--c)]" : "border-transparent text-dark-slate/75 hover:text-dark-slate"}`}>
              {t(`scope_${key}`)} <span className="ml-0.5 text-[15px] font-normal">{count}</span>
            </button>
          ))}
        </div>
        <div className="flex min-w-0 items-center gap-2 pb-2.5 max-sm:w-full">
          <label className="relative min-w-0 flex-1 sm:w-52">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-slate/70" />
            <input type="search" value={filters.query} onChange={(e) => onFilters({ query: e.target.value })} placeholder={t("search")} aria-label={t("search")} className={`${FIELD} pl-10`} />
          </label>
          <button type="button" aria-expanded={open} aria-controls="task-choices" onClick={() => setOpen((v) => !v)} className={LIGHT}>
            <SlidersHorizontal aria-hidden className="h-4 w-4" />{chosen > 0 ? t("filterCount", { count: chosen }) : t("filter")}<ChevronDown aria-hidden className={`h-4 w-4 ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {open && (
        <div id="task-choices" className="flex flex-wrap items-center gap-3 border-b border-dark-slate/15 py-3">
          <Choice label={tBoard("filterCategoryLabel")} all={tBoard("allCategories")} value={filters.category} onPick={(category) => onFilters({ category })} options={Object.keys(CATEGORY_META).map((k) => [k, tShared(CATEGORY_LABEL_KEYS[k] as "categoryTeknik")])} />
          <Choice label={tBoard("filterPriorityLabel")} all={tBoard("allPriorities")} value={filters.priority} onPick={(priority) => onFilters({ priority })} options={Object.keys(PRIORITY_META).map((k) => [k, tShared(PRIORITY_LABEL_KEYS[k] as "priorityLow")])} />
          {members.length > 0 && <Choice label={tBoard("filterAssigneeLabel")} all={tBoard("allAssignees")} value={filters.assignee} onPick={(assignee) => onFilters({ assignee })} options={members.map((m) => [m.id, m.name ?? m.id])} />}
          {lanes && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-semibold text-dark-slate"><input type="checkbox" checked={lanes.on} onChange={lanes.toggle} className="h-5 w-5 accent-[var(--c)]" />{t("byArea")}</label>}
          {chosen > 0 && <button type="button" onClick={() => onFilters({ category: "", priority: "", assignee: "" })} className="min-h-11 text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{tBoard("clearFilters")}</button>}
        </div>
      )}

      {(step || help.on || help.count > 0) && (
        <div className="flex flex-wrap gap-2 pt-3">
          {step && <button type="button" onClick={step.clear} aria-label={`${step.label}. ${tBoard("stepFilterClear")}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--t)] px-4 text-[15px] font-semibold text-[var(--c)]">{step.label}<X aria-hidden className="h-4 w-4" /></button>}
          {(help.on || help.count > 0) && <button type="button" aria-pressed={help.on} onClick={help.toggle} className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-[#5C3A00] ${help.on ? "bg-[#FFE2A8] ring-2 ring-[#5C3A00]" : "bg-[#FFF1D6] hover:bg-[#FFE2A8]"}`}><HandHelping aria-hidden className="h-4 w-4" />{t("needHelp", { count: help.count })}{help.on && <X aria-hidden className="h-4 w-4" />}</button>}
        </div>
      )}
    </header>
  );
}

function Choice({ label, all, value, onPick, options }: { label: string; all: string; value: string; onPick: (v: string) => void; options: string[][] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)} className={`${FIELD} sm:w-auto`}>
      <option value="">{all}</option>
      {options.map(([k, text]) => <option key={k} value={k}>{text}</option>)}
    </select>
  );
}
