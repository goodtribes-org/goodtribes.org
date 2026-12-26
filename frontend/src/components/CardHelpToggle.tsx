"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { setCardNeedsHelp, askMentorsForHelp } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/help-actions";
import { MENTOR_AREAS, suggestedMentorArea } from "@/lib/mentorAreas";
import type { Card } from "@/components/kanbanShared";

// "Behöver hjälp" in the card dialog (steg 14b, #526): a marker, so the card
// stays in its column. Marking it tells the project's leads. Asking mentors
// too is a choice (beslut 9, 2026-12-11), never part of marking.
export default function CardHelpToggle({ card, onSaved }: { card: Card; onSaved: (patch: Partial<Card>) => void }) {
  const t = useTranslations("CardHelp");
  const [marked, setMarked] = useState(!!card.needsHelpAt);
  const [note, setNote] = useState(card.needsHelpNote ?? "");
  const [savedNote, setSavedNote] = useState(card.needsHelpNote ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tAreas = useTranslations("ApplyForm");
  const [askOpen, setAskOpen] = useState(false);
  const [area, setArea] = useState<string>(suggestedMentorArea(card.category));
  const [askResult, setAskResult] = useState<string | null>(null);

  async function askMentors() {
    setPending(true);
    setAskResult(null);
    const res = await askMentorsForHelp(card.projectSlug, card.id, area);
    setPending(false);
    if ("error" in res) {
      setAskResult(res.error === "draft" ? t("mentorDraft") : t("error"));
      return;
    }
    setAskResult(res.sent > 0 ? t("mentorSent", { count: res.sent }) : t("mentorNone"));
    if (res.sent > 0) setAskOpen(false);
  }

  async function save(next: boolean, nextNote: string) {
    setPending(true);
    setError(null);
    const res = await setCardNeedsHelp(card.projectSlug, card.id, next, nextNote);
    setPending(false);
    if ("error" in res) {
      setError(t("error"));
      setMarked(!!card.needsHelpAt);
      return;
    }
    setMarked(next);
    setSavedNote(next ? nextNote : "");
    if (!next) setNote("");
    onSaved({ needsHelpAt: next ? (card.needsHelpAt ?? new Date().toISOString()) : null, needsHelpNote: next ? nextNote.trim() || null : null });
  }

  return (
    <>
      <span className="font-bold text-[#1D2B26]">{t("label")}</span>
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={marked}
            disabled={pending}
            onChange={(e) => save(e.target.checked, note)}
            className="h-5 w-5 shrink-0 accent-amber-600"
          />
          <span className="text-[15px] text-[#1D2B26]">{marked ? t("markedHelp") : t("help")}</span>
        </label>
        {marked && (
          <input
            type="text"
            value={note}
            maxLength={280}
            placeholder={t("notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { if (note !== savedNote) save(true, note); }}
            className="w-full border border-amber-200 rounded-md px-2 py-1 text-[16px] text-[#1D2B26] focus:outline-none focus:border-amber-400 bg-amber-50/40"
          />
        )}
        {marked && !askOpen && !askResult && (
          <button type="button" onClick={() => setAskOpen(true)} className="text-[15px] font-medium text-amber-700 hover:underline">
            {t("askMentor")}
          </button>
        )}
        {marked && askOpen && (
          <div className="flex flex-wrap items-center gap-2 text-[15px] text-[#1D2B26]">
            <label className="flex items-center gap-1.5">
              {t("mentorArea")}
              <select value={area} onChange={(e) => setArea(e.target.value)} className="rounded-md border border-amber-200 bg-white px-1.5 py-0.5 text-[15px] text-[#1D2B26]">
                {MENTOR_AREAS.map((a) => (
                  <option key={a.value} value={a.value}>{tAreas(a.key)}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={askMentors} disabled={pending} className="rounded-full bg-amber-600 px-3 py-0.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
              {t("mentorSend")}
            </button>
            <button type="button" onClick={() => setAskOpen(false)} className="text-[#1D2B26] hover:text-[#1D2B26]">{t("mentorCancel")}</button>
            <p className="w-full text-[14px] text-[#1D2B26]">{t("mentorHint")}</p>
          </div>
        )}
        {askResult && <p role="status" className="text-[15px] text-[#1D2B26]">{askResult}</p>}
        {error && <p role="alert" className="text-[15px] text-red-600">{error}</p>}
      </div>
    </>
  );
}
