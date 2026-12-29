"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, Clock, HandHelping, ListChecks, MessageCircle, PauseCircle, Star } from "lucide-react";
import { Avatar, type Card } from "@/components/kanbanShared";
import { getPriorityTokenValue } from "@/lib/priorityTokens";

const Fact = ({ icon, children, className = "" }: { icon?: ReactNode; children: ReactNode; className?: string }) => <span className={`inline-flex items-center gap-1 ${className}`}>{icon}{children}</span>;
const ICON = "h-3.5 w-3.5 shrink-0";

/** What is worth knowing about a task before opening it, the same in the list, on the board and beside them. */
export function TaskFacts({ card: c, step = false }: { card: Card; step?: boolean }) {
  const t = useTranslations("OnePlace.tasks");
  const tFirst = useTranslations("FirstTasks");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const locale = useLocale();
  const done = c.column === "DONE";
  const steps = c.subtasks ?? [];
  const talk = c.comments?.length ?? 0;
  const due = c.dueDate && new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" }).format(new Date(c.dueDate));
  const late = !done && !!c.dueDate && new Date(c.dueDate).getTime() < Date.now() - 86_400_000;
  return (
    <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[14.5px] leading-snug text-dark-slate/80">
      {c.needsHelpAt && !done && <Fact icon={<HandHelping aria-hidden className={ICON} />} className="font-semibold text-[#7A4B00]">{t("helpMark")}</Fact>}
      {c.awaitingDecisionAt && !done && <Fact icon={<PauseCircle aria-hidden className={ICON} />} className="font-semibold text-[#1F5673]">{t("decisionMark")}</Fact>}
      {!!c.waitingOn?.length && <Fact icon={<PauseCircle aria-hidden className={ICON} />}>{t("waitsFor", { title: c.waitingOn[0] })}</Fact>}
      {step && c.stepKey && tStep.has(c.stepKey as "about") && <Fact>{tStep(c.stepKey as "about")}</Fact>}
      {due && !done && <Fact icon={<CalendarDays aria-hidden className={ICON} />} className={late ? "font-semibold text-[#A12B1B]" : ""}>{t("due", { date: due })}</Fact>}
      {c.firstTaskTime && !done && <Fact icon={<Clock aria-hidden className={ICON} />}>{tFirst(`time_${c.firstTaskTime}` as "time_HOUR1")}</Fact>}
      {steps.length > 0 && !done && <Fact icon={<ListChecks aria-hidden className={ICON} />}>{t("steps", { done: steps.filter((s) => s.done).length, total: steps.length })}</Fact>}
      {talk > 0 && <Fact icon={<MessageCircle aria-hidden className={ICON} />}>{t("comments", { count: talk })}</Fact>}
      {c.source === "github" ? <Fact>GitHub{c.githubNumber ? ` #${c.githubNumber}` : ""}</Fact> : !done && <Fact icon={<Star aria-hidden className={`${ICON} text-[#E39A00]`} fill="currentColor" />}>{c.lockedTokenValue ?? getPriorityTokenValue(c.priority)} TT</Fact>}
    </span>
  );
}

/** Who has the task, or that nobody does. */
export function TaskWho({ card: c, free, names = false }: { card: Card; free: boolean; names?: boolean }) {
  const t = useTranslations("OnePlace.tasks");
  if (c.assignee) {
    const name = c.assignee.name ?? t("someone");
    return <span title={name} className="inline-flex shrink-0 items-center gap-2 text-[14.5px] text-dark-slate/85"><span className="[&>*]:!h-8 [&>*]:!w-8 [&>*]:!text-[12px]"><Avatar name={c.assignee.name} image={c.assignee.image} /></span><span className={names ? "max-sm:sr-only" : "sr-only"}>{name.split(" ")[0]}</span></span>;
  }
  if (free) return <span className="shrink-0 rounded-full bg-[var(--t)] px-3 py-1 text-[14px] font-bold text-[var(--c)]">{t("free")}</span>;
  return null;
}

/** A task as a line to open: the whole line is the button. */
export function TaskRow({ card, free, names, step, who = true, onOpen, children }: { card: Card; free: boolean; names?: boolean; step?: boolean; who?: boolean; onOpen: (c: Card) => void; children?: ReactNode }) {
  const done = card.column === "DONE";
  return (
    <li className="flex items-center gap-3">
      {children}
      <button type="button" data-card-id={card.id} onClick={() => onOpen(card)} className="group flex min-h-[68px] min-w-0 flex-1 items-center gap-4 py-3 text-left">
        <span className="grid min-w-0 flex-1 gap-1">
          <span className={`break-words text-[17px] font-semibold leading-snug underline-offset-4 group-hover:underline ${done ? "text-dark-slate/70" : "text-dark-slate"}`}>{card.title}</span>
          <TaskFacts card={card} step={step} />
        </span>
        {who && <TaskWho card={card} free={free} names={names} />}
      </button>
    </li>
  );
}
