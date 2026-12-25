"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, Lock, Pencil, Users } from "lucide-react";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import FounderVetoChoice from "@/components/FounderVetoChoice";
import type { FounderVetoMode } from "@/lib/founderVetoRules";
import { GUIDE_AREAS, MAX_ANSWER_LENGTH, type GuideArea } from "@/lib/dreamGuide";

// Drömguiden's summary (#984, Niklas's sketch 2026-12-25): the dream, what
// was said, one choice and the button. Everything else has a value already
// and waits under "Fler val", whose row says what applies while it's closed.
// The guide (DreamGuide.tsx) owns all state; this only shows it.

const LINK = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#115C43] underline underline-offset-4";

type Set<T> = (v: T) => void;

export default function GuideSummary(p: {
  /** Welcome back, the name question: what has to be seen first. */
  top: ReactNode;
  /** Limits, a closed challenge, errors: right above the button. */
  notices: ReactNode;
  answers: Partial<Record<GuideArea, string>>;
  onDream: Set<string>;
  onChange: (area: GuideArea) => void;
  onAnswerOpen: () => void;
  onConditions: () => void;
  conditions: string;
  share: boolean;
  setShare: Set<boolean>;
  draft: boolean;
  draftAvailable: boolean;
  setDraft: Set<boolean>;
  microTask: boolean;
  setMicroTask: Set<boolean>;
  veto: FounderVetoMode;
  setVeto: Set<FounderVetoMode>;
  models: { slug: string; title: string }[];
  modelSlug: string | undefined;
  setModelSlug: Set<string | undefined>;
  similar: ReactNode;
  isLoggedIn: boolean;
  creating: boolean;
  disabled: boolean;
  onCreate: () => void;
}) {
  const t = useTranslations("DreamGuide");
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const { answers, share } = p;
  const dream = answers.dream?.trim() ?? "";
  const rest = GUIDE_AREAS.filter((a) => a !== "dream");
  const open = rest.filter((a) => !answers[a]?.trim()).length;
  const model = p.models.find((m) => m.slug === p.modelSlug);
  const now = [
    p.draft ? t("summary.nowDraft") : t("summary.nowOwnWords"),
    p.microTask && t("summary.nowTask"),
    !share && t(`summary.nowVeto.${p.veto}`),
    !share && model && t("summary.nowModel", { title: model.title }),
    !share && p.conditions,
  ].filter(Boolean).join(", ");

  return (
    <div className="text-[#1B2F2A]">
      {p.top}
      <h1 className="m-0 text-sm font-semibold text-[#B84300]">{t("summary.dreamHeading")}</h1>
      {editing ? (
        <div className="mt-3">
          <textarea
            id="guide-dream"
            autoFocus
            aria-label={t("summary.dreamHeading")}
            rows={4}
            maxLength={MAX_ANSWER_LENGTH}
            value={answers.dream ?? ""}
            onChange={(e) => p.onDream(e.target.value)}
            className="w-full rounded-2xl border border-[#7F9A8E] p-4 text-lg"
          />
          <button type="button" disabled={!dream} onClick={() => setEditing(false)} className="mt-2 inline-flex min-h-11 items-center rounded-full border border-[#115C43] px-5 text-sm font-semibold text-[#115C43] hover:bg-[#EAF5EF] disabled:opacity-60">
            {t("summary.dreamDone")}
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <p className={`${newHomeDisplayFont.className} m-0 whitespace-pre-line [overflow-wrap:anywhere] font-bold ${dream.length > 160 ? "text-xl leading-snug sm:text-2xl" : "text-[26px] leading-[1.15] sm:text-[36px]"}`}>{dream || t("summary.noDream")}</p>
          <button type="button" onClick={() => setEditing(true)} className={LINK}><Pencil size={14} aria-hidden /> {t("change")}<span className="sr-only"> {t("questions.dream.area")}</span></button>
        </div>
      )}

      <ul className="m-0 mt-3 list-none space-y-2 border-t border-[#E3EAE6] p-0 pt-4 text-[15px]">
        {rest.filter((a) => answers[a]?.trim()).map((a) => (
          <li key={a} className="flex items-start justify-between gap-4">
            <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]"><b>{t(`questions.${a}.area`)}:</b> {answers[a]}</span>
            <button type="button" onClick={() => p.onChange(a)} className="min-h-6 shrink-0 text-sm font-semibold text-[#115C43] underline underline-offset-4">{t("change")}<span className="sr-only"> {t(`questions.${a}.area`)}</span></button>
          </li>
        ))}
        {open > 0 && (
          <li className="text-[#4B5F57]">
            {t(share ? "summary.openLaterShare" : "summary.openLater", { count: open })}{" "}
            <button type="button" onClick={p.onAnswerOpen} className="min-h-6 font-semibold text-[#115C43] underline underline-offset-4">{t("summary.answerNow")}</button>
          </li>
        )}
      </ul>

      <fieldset className="m-0 mt-6 border-0 p-0">
        <legend className="p-0 text-base font-bold">{t("summary.choiceHeading")}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {([[false, "drive"], [true, "share"]] as const).map(([v, key]) => (
            <label key={key} className={`flex cursor-pointer gap-3 rounded-2xl border-2 p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#115C43] ${share === v ? "border-[#115C43] bg-[#EAF5EF]" : "border-[#C9D6CF]"}`}>
              <input type="radio" name="guide-share" checked={share === v} onChange={() => p.setShare(v)} className="mt-1 h-4 w-4 shrink-0 accent-[#115C43]" />
              <span><b className="block">{t(`summary.${key}Title`)}</b><span className="text-sm text-[#4B5F57]">{t(`summary.${key}Body`)}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {p.notices}

      <button type="button" onClick={p.onCreate} disabled={p.disabled} className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#115C43] px-7 text-base font-semibold text-white hover:bg-[#0c4733] disabled:opacity-60 sm:w-auto">
        {share ? (p.creating ? t("summary.sharing") : t("summary.shareDreamButton")) : p.creating ? t("summary.creating") : t("summary.create")}
        <ArrowRight size={18} aria-hidden />
      </button>
      <p className="mb-0 mt-3 flex items-start gap-2 text-sm text-[#4B5F57]">
        {share ? <Users size={16} className="mt-0.5 shrink-0" aria-hidden /> : <Lock size={16} className="mt-0.5 shrink-0" aria-hidden />}
        <span>{share ? t("summary.seenByAll") : t("summary.seenByYou")}{!p.isLoggedIn && ` ${share ? t("summary.loginNoteShare") : t("summary.loginNote")}`}</span>
      </p>

      <div className="mt-6 border-t border-[#E3EAE6] pt-4">
        <button type="button" aria-expanded={more} aria-controls="guide-more" onClick={() => setMore(!more)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm">
          <span className="min-w-0"><b className="text-[15px]">{t("summary.more")}</b><span className="block text-[#4B5F57]">{t("summary.now", { choices: now })}</span></span>
          <ChevronDown size={20} className={`shrink-0 transition-transform ${more ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <div id="guide-more" hidden={!more} className="mt-3 space-y-5 text-[15px]">
          {p.draftAvailable ? (
            <Toggle on={p.draft} set={p.setDraft} title={t("summary.withAi")} body={t("summary.withAiBody")} />
          ) : (
            <p className="m-0 text-sm text-[#4B5F57]">{t("summary.aiUnavailable")}</p>
          )}
          <Toggle on={p.microTask} set={p.setMicroTask} title={t("summary.microTaskLabel")} body={t("summary.microTaskHint")} />
          {!share && (
            <>
              <div>
                <b>{t("summary.conditionsHeading")}</b>
                <span className="block text-sm text-[#4B5F57]">{p.conditions || t("summary.conditionsHint")}</span>
                <button type="button" onClick={p.onConditions} className={LINK}>{t(p.conditions ? "change" : "summary.conditionsAdd")}<span className="sr-only"> {t("summary.conditionsHeading")}</span></button>
              </div>
              {/* Grundarens veto (#917): an open dream is for someone else to drive, so it isn't asked there. */}
              <FounderVetoChoice value={p.veto} onChange={p.setVeto} />
              {/* Förebild (#481): only for a project of your own. */}
              {p.models.length > 0 && (
                <label className="block">
                  <b>{t("summary.modelHeading")}</b>
                  <span className="block text-sm text-[#4B5F57]">{t("summary.modelHint")}</span>
                  <select value={p.modelSlug ?? ""} onChange={(e) => p.setModelSlug(e.target.value || undefined)} className="mt-2 w-full rounded-xl border border-[#7F9A8E] bg-white p-3">
                    <option value="">{t("summary.modelNone")}</option>
                    {p.models.map((m) => <option key={m.slug} value={m.slug}>{m.title}</option>)}
                  </select>
                </label>
              )}
            </>
          )}
          {p.similar}
        </div>
      </div>
    </div>
  );
}

function Toggle({ on, set, title, body }: { on: boolean; set: Set<boolean>; title: string; body: string }) {
  return (
    <label className="flex cursor-pointer gap-3">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#115C43]" />
      <span><b>{title}</b><span className="block text-sm text-[#4B5F57]">{body}</span></span>
    </label>
  );
}
