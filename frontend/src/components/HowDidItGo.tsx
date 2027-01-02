"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { X } from "lucide-react";
import { TaskReminder } from "@/components/TaskText";
import CardDialog from "@/components/CardDialog";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

const INK = "text-[#1D2B26]";

// "Hur gick det?" outside the task card (#1000): the map and Min dag ask it
// too, so whoever approves has something to read. Leaving it changes nothing.
// `send` returns an error to show, or nothing when it is handed in.
const draftKey = (cardId: string) => `gt:hand-in:${cardId}`;
/** What was written before the task had to be opened, handed over once. */
export function takeHandInDraft(cardId: string): string {
  try {
    const text = sessionStorage.getItem(draftKey(cardId)) ?? "";
    sessionStorage.removeItem(draftKey(cardId));
    return text;
  } catch { return ""; }
}

export default function HowDidItGo({ cardId, href, title, what, alone, send, onClose }: { cardId: string; /** The task itself, when it has to be read again. */ href: string; title: string; /** What was to be done, to read again (#1121). */ what?: string | null; /** It is done at once; nobody else approves it. */ alone: boolean; send: (text: string) => Promise<string | void>; onClose: () => void }) {
  const t = useTranslations("TaskCard");
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  return (
    <CardDialog label={`${t("howTitle")} ${title}`} panel={false} onClose={onClose}>
      <form
        className="overflow-y-auto p-5 sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          setError(undefined);
          start(async () => setError((await send(text.trim()).catch(() => t("failed"))) ?? undefined));
        }}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="m-0 break-words text-[15px] font-semibold text-[var(--c)]">{title}</p>
            <h2 className={`${newHomeDisplayFont.className} m-0 mt-1 text-[26px] font-bold leading-tight ${INK}`}>{t("howTitle")}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t("cancel")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#EEF2EF] hover:bg-[#E2E8E4]"><X aria-hidden className={`h-5 w-5 ${INK}`} /></button>
        </div>
        <TaskReminder html={what} className="mt-4" />
        <p id="how-help" className={`mb-0 mt-2 text-[16px] ${INK}`}>{t(alone ? "howTextLead" : "howText")} {t("howSaved")}</p>
        <textarea data-autofocus aria-label={t("howTitle")} aria-describedby="how-help" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} rows={4} className="mt-3 w-full rounded-2xl border border-[#7C8781] p-4 text-[16px] outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]" />
        {error && <p role="alert" className="m-0 mt-2 text-[15px] font-semibold text-[#A12B1B]">{error} <Link href={href} onClick={() => { try { sessionStorage.setItem(draftKey(cardId), text); } catch {} }} className="underline underline-offset-2">{t("openTask")}</Link></p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" disabled={busy || (!alone && !text.trim())} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--c)] px-6 text-[16px] font-bold text-white hover:opacity-90 disabled:opacity-50">{t(alone ? "finish" : "handIn")}</button>
          <button type="button" onClick={onClose} className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[var(--c)] px-5 text-[16px] font-bold text-[var(--c)] hover:bg-[var(--t)]">{t("cancel")}</button>
        </div>
      </form>
    </CardDialog>
  );
}
