"use client";

// An organisation's goals on its page (PRD 4g): each goal gathers projects
// the organisation started or supports, with phase and pulse per project and
// the goal's most worrying pulse at the top. Leads add, edit and remove goals
// and link projects. Nothing is summed across a goal.

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { DISPLAY_PHASES, PROJECT_PHASE_COLOR } from "@/lib/projectPhase";
import type { PulseStatus } from "@/lib/yourTribe";
import { addProjectToGoal, createGoal, deleteGoal, removeProjectFromGoal, updateGoal } from "./goal-actions";

export type GoalView = {
  id: string; title: string; why: string | null; targetYear: number | null;
  lead: { id: string; name: string | null } | null; status: PulseStatus;
  projects: { id: string; slug: string; title: string; phase: string; pulse: PulseStatus; started: boolean; latestUpdate: { title: string; at: string } | null }[];
};

const PULSE_STYLE: Record<PulseStatus, { bg: string; fg: string; dot: string }> = {
  moving: { bg: "#E8F3E9", fg: "#2F6B35", dot: "#3E8E47" },
  slowing: { bg: "#FFF3DF", fg: "#7A4B00", dot: "#E09A1A" },
  still: { bg: "#FDECEA", fg: "#B42318", dot: "#D9534F" },
};

export default function OrgGoals({ slug, orgName, goals, canManage, linkable, people }: {
  slug: string; orgName: string; goals: GoalView[]; canManage: boolean;
  linkable: { id: string; title: string }[]; people: { id: string; name: string }[];
}) {
  const t = useTranslations("OrgGoals");
  const [adding, setAdding] = useState(false);
  if (!goals.length && !canManage) return null;
  return (
    <section>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className={`${newHomeDisplayFont.className} text-[32px] font-extrabold leading-tight`}>{t("heading")}</h2>
        {canManage && !adding && (
          <button onClick={() => setAdding(true)} className="text-base font-medium text-coral hover:underline">{t("newGoal")}</button>
        )}
      </div>
      <p className="mb-5 mt-1 text-lg text-[#4A514D]">{t("intro", { name: orgName })}</p>
      {adding && <GoalForm slug={slug} people={people} onDone={() => setAdding(false)} />}
      {!goals.length && !adding && <p className="text-base text-[#4A514D]">{t("empty")}</p>}
      <div className="flex flex-col gap-3">
        {goals.map((g, i) => <GoalCard key={g.id} g={g} slug={slug} canManage={canManage} linkable={linkable} people={people} defaultOpen={i === 0} />)}
      </div>
    </section>
  );
}

function Pill({ s }: { s: PulseStatus }) {
  const t = useTranslations("OrgGoals");
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-bold" style={{ background: PULSE_STYLE[s].bg, color: PULSE_STYLE[s].fg }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: PULSE_STYLE[s].dot }} />{t(`pulse.${s}`)}
    </span>
  );
}

function GoalCard({ g, slug, canManage, linkable, people, defaultOpen }: {
  g: GoalView; slug: string; canManage: boolean; linkable: { id: string; title: string }[]; people: { id: string; name: string }[]; defaultOpen: boolean;
}) {
  const t = useTranslations("OrgGoals");
  const tPhase = useTranslations("ProjectPhase");
  const locale = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const free = linkable.filter((p) => !g.projects.some((x) => x.id === p.id));
  const meta = [g.targetYear ? t("byYear", { year: g.targetYear }) : null, g.lead?.name ? t("lead", { name: g.lead.name }) : null, t("projectCount", { count: g.projects.length })].filter(Boolean).join(" · ");

  if (editing) return <GoalForm slug={slug} people={people} goal={g} onDone={() => setEditing(false)} />;
  return (
    <article className="rounded-[20px] border border-[#DEE1DD] bg-white">
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={open}>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-dark-slate">{g.title}</span>
            {g.projects.length > 0 && <Pill s={g.status} />}
          </span>
          <span className="mt-0.5 block text-[15px] text-[#4A514D]">{meta}</span>
          {/* Where the goal's projects are, as a small strip over the phases. */}
          <span className="mt-2 flex gap-1">
            {DISPLAY_PHASES.map((ph) => {
              const n = g.projects.filter((p) => p.phase === ph.value).length;
              return (
                <span key={ph.value} className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={`h-1.5 rounded-full ${n ? "bg-seagrass" : "bg-[#EEECE7]"}`} />
                  <span className={`truncate text-[13px] ${n ? "text-dark-slate" : "text-[#5B625E]"}`}>{tPhase(ph.value)}{n ? ` · ${n}` : ""}</span>
                </span>
              );
            })}
          </span>
        </span>
        <span className="text-[#4A514D]">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="border-t border-muted-teal/20 px-4 pb-3 pt-3">
          {g.why && <p className="mb-2 text-base text-dark-slate/70"><b className="text-dark-slate">{t("why")}</b> {g.why}</p>}
          {g.projects.length === 0 && <p className="text-base text-[#4A514D]">{t("noProjects")}</p>}
          <ul className="flex flex-col">
            {g.projects.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-muted-teal/10 py-2 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-base">
                    <Link href={`/projects/${p.slug}`} className="font-medium text-dark-slate hover:underline">{p.title}</Link>
                    <span className={`rounded px-1.5 py-0.5 text-sm ${PROJECT_PHASE_COLOR[p.phase] ?? ""}`}>{tPhase(p.phase)}</span>
                    <span className="text-sm text-[#4A514D]">{p.started ? t("startedByUs") : t("supportedByUs")}</span>
                  </p>
                  {p.latestUpdate && <p className="text-[15px] text-[#4A514D]">{t("latestUpdate", { title: p.latestUpdate.title, date: new Date(p.latestUpdate.at).toLocaleDateString(locale, { timeZone: "Europe/Stockholm", day: "numeric", month: "short" }) })}</p>}
                </div>
                <Pill s={p.pulse} />
                {canManage && (
                  <button disabled={pending} onClick={() => start(() => removeProjectFromGoal(slug, g.id, p.id))} className="text-sm text-[#4A514D] hover:text-watermelon">{t("remove")}</button>
                )}
              </li>
            ))}
          </ul>
          {canManage && (
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-muted-teal/20 pt-2 text-[15px]">
              {free.length > 0 ? (
                <select disabled={pending} defaultValue="" onChange={(e) => { const v = e.target.value; if (v) start(() => addProjectToGoal(slug, g.id, v)); e.target.value = ""; }} className="max-w-full rounded border border-muted-teal/50 bg-white px-2 py-1 text-[15px]">
                  <option value="">{t("addProject")}</option>
                  {free.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              ) : <span className="text-[#4A514D]">{linkable.length ? t("noLinkable") : t("noneToLink")}</span>}
              <button onClick={() => setEditing(true)} className="font-medium text-[#4A514D] hover:text-dark-slate">{t("edit")}</button>
              <button disabled={pending} onClick={() => { if (confirm(t("deleteConfirm"))) start(() => deleteGoal(slug, g.id)); }} className="text-[#4A514D] hover:text-watermelon">{t("delete")}</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function GoalForm({ slug, people, goal, onDone }: { slug: string; people: { id: string; name: string }[]; goal?: GoalView; onDone: () => void }) {
  const t = useTranslations("OrgGoals");
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) => start(async () => { await (goal ? updateGoal(slug, goal.id, fd) : createGoal(slug, fd)); onDone(); })}
      className="mb-3 flex flex-col gap-2 rounded-[20px] border border-[#DEE1DD] bg-white p-4"
    >
      <input name="title" required maxLength={140} defaultValue={goal?.title} placeholder={t("titlePlaceholder")} className="rounded border border-muted-teal/50 px-3 py-2 text-base font-semibold" />
      <textarea name="why" rows={2} maxLength={600} defaultValue={goal?.why ?? ""} placeholder={t("whyPlaceholder")} className="rounded border border-muted-teal/50 px-3 py-2 text-base" />
      <div className="flex flex-wrap gap-2">
        <input name="targetYear" type="number" min={2000} max={2100} defaultValue={goal?.targetYear ?? ""} placeholder={t("yearPlaceholder")} className="w-32 rounded border border-muted-teal/50 px-3 py-1.5 text-base" />
        <select name="leadUserId" defaultValue={goal?.lead?.id ?? ""} className="rounded border border-muted-teal/50 bg-white px-2 py-1.5 text-base">
          <option value="">{t("noLead")}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="rounded bg-coral px-4 py-1.5 text-base font-semibold text-white hover:bg-watermelon disabled:opacity-50">{goal ? t("save") : t("create")}</button>
        <button type="button" onClick={onDone} className="px-2 text-base text-[#4A514D]">{t("cancel")}</button>
      </div>
    </form>
  );
}
