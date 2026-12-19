"use client";

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { requestPersonalMentor } from "../personal-actions";

// Ask a mentor to be your own sounding board (PRD 4i). For people 18 or older;
// the confirmation is asked once and remembered.
export default function PersonalMentorForm({ mentorId, mentorName, loggedIn, adultConfirmed, status }: {
  mentorId: string; mentorName: string; loggedIn: boolean; adultConfirmed: boolean;
  status: "PENDING" | "ACTIVE" | null;
}) {
  const t = useTranslations("PersonalMentor");
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "ACTIVE") return <p className="text-sm font-medium text-seagrass">{t("statusActive", { name: mentorName })}</p>;
  if (status === "PENDING" || sent) return <p className="text-sm text-dark-slate/70">{t("statusPending", { name: mentorName })}</p>;
  if (!loggedIn) {
    return (
      <p className="text-sm text-dark-slate/60">
        {t.rich("mustLogIn", { link: (c) => <Link href="/login" className="text-coral hover:underline">{c}</Link> })}
      </p>
    );
  }
  return (
    <form
      action={(fd) => start(async () => {
        const res = await requestPersonalMentor(mentorId, String(fd.get("message") ?? ""), fd.get("adult") === "on");
        if ("error" in res) { setError(t(`error.${res.error}`)); return; }
        setError(null); setSent(true);
      })}
      className="flex flex-col gap-3"
    >
      <textarea name="message" rows={3} maxLength={1000} placeholder={t("messagePlaceholder")} className="rounded border border-muted-teal/50 px-3 py-2 text-sm" />
      {!adultConfirmed && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="adult" className="mt-0.5" required />
          <span>{t("confirmAdult")}<span className="block text-xs text-dark-slate/50">{t("confirmAdultHint")}</span></span>
        </label>
      )}
      {error && <p className="text-sm text-watermelon">{error}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">
          {t("send", { name: mentorName })}
        </button>
      </div>
    </form>
  );
}
