"use client";

import { useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import MessageButton from "@/components/MessageButton";
import { endPersonalMentorship, respondPersonalMentor } from "@/app/[locale]/mentors/personal-actions";

// Personal mentorships (PRD 4i), seen from either side: the mentor answers
// requests; either side can end. Talking happens in the ordinary messages.
export type PersonalRow = {
  id: string; status: "PENDING" | "ACTIVE"; message: string | null;
  other: { id: string; name: string | null; href: string | null };
};

export default function PersonalMentorList({ rows, asMentor }: { rows: PersonalRow[]; asMentor: boolean }) {
  const t = useTranslations("PersonalMentor");
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y divide-muted-teal/40 overflow-hidden rounded-lg border border-muted-teal">
      {rows.map((r) => {
        const name = r.other.name ?? t("someone");
        return (
          <li key={r.id} className="flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              {r.other.href ? <Link href={r.other.href} className="font-semibold text-dark-slate hover:text-seagrass">{name}</Link> : <span className="font-semibold text-dark-slate">{name}</span>}
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.status === "ACTIVE" ? "bg-seagrass/10 text-seagrass" : "bg-[#FFF3DF] text-[#7A4B00]"}`}>
                {r.status === "ACTIVE" ? t("active") : asMentor ? t("waitingForYou") : t("waitingForMentor")}
              </span>
            </div>
            {r.message && <p className="text-sm text-dark-slate/70">{r.message}</p>}
            <div className="flex flex-wrap items-center gap-3">
              {asMentor && r.status === "PENDING" && (
                <>
                  <button disabled={pending} onClick={() => start(() => respondPersonalMentor(r.id, true))} className="rounded bg-coral px-3 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">{t("accept")}</button>
                  <button disabled={pending} onClick={() => start(() => respondPersonalMentor(r.id, false))} className="text-sm text-dark-slate/60 hover:text-dark-slate">{t("decline")}</button>
                </>
              )}
              {r.status === "ACTIVE" && <MessageButton toUserId={r.other.id} toUserName={name} />}
              {(r.status === "ACTIVE" || !asMentor) && (
                <button disabled={pending} onClick={() => { if (confirm(t("endConfirm"))) start(() => endPersonalMentorship(r.id)); }} className="text-xs text-dark-slate/40 hover:text-watermelon">
                  {r.status === "ACTIVE" ? t("end") : t("withdraw")}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
