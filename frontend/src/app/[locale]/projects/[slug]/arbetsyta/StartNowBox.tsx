"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { remindLater } from "@/app/remind-later-actions";
import { startLaterKey, type StartNow } from "@/lib/startNowRules";
import type { StartArea } from "@/lib/startQuestionRules";
import StartQuestionForm from "../borja/StartQuestionForm";

// Private start on Hem (#1000): the question that is still open, answered
// where you stand, and then a person to show the dream to. "Ta den senare"
// is Påminn senare: it comes back in a week, only for whoever pressed it.
export default function StartNowBox({ slug, projectId, now }: { slug: string; projectId: string; now: StartNow }) {
  const t = useTranslations("ProjectStart");
  const tGuide = useTranslations("DreamGuide");
  const router = useRouter();
  const [saved, setSaved] = useState<StartArea | null>(null);
  const [problem, setProblem] = useState<"changed" | "taken" | "laterFailed" | null>(null);
  const [pending, start] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  const box = useRef<HTMLElement>(null);
  const putOff = useRef(false);
  const what = now.kind === "question" ? now.question.area : now.kind;
  // The next question takes over from the one put off, also for the keyboard.
  useEffect(() => {
    if (putOff.current) box.current?.focus();
    putOff.current = false;
  }, [what]);
  useEffect(() => {
    if (saved) status.current?.focus();
  }, [saved]);
  const later = async (what: StartArea | "invite") => {
    setSaved(null);
    const res = await remindLater({ todoKey: startLaterKey(projectId, what) }, "week").catch(() => ({ error: "invalid" as const }));
    setProblem("error" in res ? "laterFailed" : null);
    if ("error" in res) return;
    putOff.current = true;
    router.refresh();
  };
  return (
    <section ref={box} id="nu" tabIndex={-1} aria-label={t("nowLabel")} className="rounded-[22px] bg-[var(--t)] px-5 py-5 text-[#1D2B26] outline-none sm:px-6">
      <p ref={status} tabIndex={-1} role="status" className={`m-0 text-[15px] font-semibold text-[var(--c)] outline-none ${saved ? "mb-3" : "sr-only"}`}>
        {saved && <><Check size={16} className="mr-1 inline" aria-hidden />{t("saved", { area: tGuide(`questions.${saved}.area`) })}</>}
      </p>
      {problem && <p role="alert" className="mb-3 mt-0 text-[15px] font-semibold text-[#8A2A0B]">{t(problem)}</p>}
      {now.kind === "question" ? (
        <StartQuestionForm
          key={now.question.area}
          slug={slug}
          q={now.question}
          submit={t("continue")}
          onSending={() => { setSaved(null); setProblem(null); }}
          onConflict={setProblem}
          onSaved={(area) => { setSaved(area); router.refresh(); }}
          onLater={() => later(now.question.area)}
        />
      ) : (
        <>
          <h2 className={`${newHomeDisplayFont.className} m-0 text-[22px] font-bold leading-tight`}>{t("doneHeading")}</h2>
          <p className="m-0 mt-1 text-[16px]">{t("invitePrivate")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href={`/projects/${slug}/members#bjud-in`} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--c)] px-6 text-[16px] font-bold text-white hover:opacity-90">{t("inviteSomeone")}</Link>
            <button type="button" disabled={pending} onClick={() => start(() => later("invite"))} className="inline-flex min-h-11 items-center text-[15px] font-bold text-[var(--c)] underline underline-offset-4">{t("notNow")}</button>
          </div>
        </>
      )}
    </section>
  );
}
