"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { setCardNeedsHelp } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/help-actions";
import type { Card } from "@/components/kanbanShared";

// "Behöver hjälp" in the card dialog (steg 14b, #526): a marker, so the card
// stays in its column. Marking it tells the project's leads.
export default function CardHelpToggle({ card, onSaved }: { card: Card; onSaved: (patch: Partial<Card>) => void }) {
  const t = useTranslations("CardHelp");
  const [marked, setMarked] = useState(!!card.needsHelpAt);
  const [note, setNote] = useState(card.needsHelpNote ?? "");
  const [savedNote, setSavedNote] = useState(card.needsHelpNote ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
      <span className="text-gray-400 pt-1">{t("label")}</span>
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={marked}
            disabled={pending}
            onChange={(e) => save(e.target.checked, note)}
            className="w-4 h-4 accent-amber-600"
          />
          <span className="text-xs text-gray-500">{marked ? t("markedHelp") : t("help")}</span>
        </label>
        {marked && (
          <input
            type="text"
            value={note}
            maxLength={280}
            placeholder={t("notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { if (note !== savedNote) save(true, note); }}
            className="w-full border border-amber-200 rounded-md px-2 py-1 text-sm text-gray-700 focus:outline-none focus:border-amber-400 bg-amber-50/40"
          />
        )}
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      </div>
    </>
  );
}
