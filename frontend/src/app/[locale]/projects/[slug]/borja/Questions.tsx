"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Lock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { maxStartAnswer, type StartArea, type StartQuestion } from "@/lib/startQuestionRules";
import { confirmStartAnswer, saveStartAnswer, type StartResult } from "./actions";

const PRIMARY = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#115C43] px-7 text-base font-semibold text-white hover:bg-[#0c4733] disabled:opacity-60";
const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-[#115C43] underline underline-offset-4";

export default function Questions({ slug, heading, dream, questions, published, notice, invite }: {
  slug: string;
  heading: string;
  dream: string;
  questions: StartQuestion[];
  published: boolean;
  notice: string | null;
  invite: ReactNode;
}) {
  const t = useTranslations("ProjectStart");
  const tGuide = useTranslations("DreamGuide");
  const [skipped, setSkipped] = useState<StartArea[]>([]);
  // Which question the words are for: they never follow along to the next one.
  const [typed, setTyped] = useState<{ area: StartArea; text: string } | null>(null);
  const [saved, setSaved] = useState<StartArea | null>(null);
  const [problem, setProblem] = useState<"changed" | "taken" | "error" | "tooLong" | null>(null);
  const [pending, start] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);

  const left = questions.filter((q) => q.state !== "answered");
  const q = left.find((x) => !skipped.includes(x.area));
  const text = typed && typed.area === q?.area ? typed.text : "";
  const draft = q?.state === "draft" ? q.text : null;

  // The next question comes in the same place: say what was saved first.
  useEffect(() => {
    if (saved) status.current?.focus();
  }, [saved]);

  function send(area: StartArea, action: () => Promise<StartResult>) {
    setProblem(null);
    setSaved(null);
    start(async () => {
      const res = await action().catch((): StartResult => ({ error: "invalid" }));
      if ("ok" in res) {
        setSaved(area);
        setTyped(null);
      } else setProblem("taken" in res ? "taken" : "changed" in res ? "changed" : res.error === "tooLong" ? "tooLong" : "error");
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-[1080px] items-start gap-5 px-4 pb-16 text-[#1B2F2A] lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 rounded-[28px] bg-white p-6 shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-9">
        <h1 className="m-0 text-sm font-semibold text-[#B84300]">{heading}</h1>
        <p className={`${newHomeDisplayFont.className} m-0 mt-3 whitespace-pre-line [overflow-wrap:anywhere] font-bold ${dream.length > 160 ? "text-xl leading-snug sm:text-2xl" : "text-[26px] leading-[1.15] sm:text-[36px]"}`}>{dream}</p>
        {notice && <p role="status" className="mb-0 mt-4 text-sm text-[#4B5F57]">{notice}</p>}

        <div className="mt-6 rounded-2xl bg-[#EAF5EF] p-5 sm:p-6">
          <p ref={status} tabIndex={-1} role="status" className={`m-0 text-sm font-semibold text-[#115C43] outline-none ${saved ? "mb-3" : "sr-only"}`}>
            {saved && <><Check size={16} className="mr-1 inline" aria-hidden />{t("saved", { area: tGuide(`questions.${saved}.area`) })}</>}
          </p>
          {(problem === "changed" || problem === "taken") && <p role="alert" className="mb-3 mt-0 text-sm font-semibold text-[#8A2A0B]">{t(problem)}</p>}
          {q ? (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(q.area, () => saveStartAnswer(slug, q.area, text, draft)); }}>
              <label htmlFor="start-answer" className="block text-lg font-bold">{tGuide(`questions.${q.area}.title`)}</label>
              <p id="start-help" className="mb-3 mt-1 text-[15px] text-[#4B5F57]">
                {tGuide(`questions.${q.area}.help`)}{q.area === "why_you" && ` ${t("whyPublic")}`}
              </p>
              {draft && (
                <div className="mb-4 rounded-2xl border border-[#B9CBC2] bg-white p-4 text-[15px]">
                  <p className="m-0 text-sm font-semibold text-[#4B5F57]">{t("draftHeading")}</p>
                  <p className="mb-0 mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{draft}</p>
                  <button type="button" disabled={pending} onClick={() => send(q.area, () => confirmStartAnswer(slug, q.area, draft))} className={`${LINK} mt-1`}>{t("draftRight")}</button>
                </div>
              )}
              <textarea
                id="start-answer"
                key={q.area}
                aria-describedby="start-help"
                rows={4}
                maxLength={maxStartAnswer(q.area)}
                value={text}
                onChange={(e) => setTyped({ area: q.area, text: e.target.value })}
                placeholder={tGuide("examplePrefix", { example: tGuide(`questions.${q.area}.example`) })}
                className="w-full rounded-2xl border border-[#7F9A8E] bg-white p-4 text-base placeholder:text-[#5E726A]"
              />
              {draft && <p className="mb-0 mt-1 text-sm text-[#4B5F57]">{t("draftReplaced")}</p>}
              {(problem === "error" || problem === "tooLong") && <p role="alert" className="mb-0 mt-2 text-sm font-semibold text-[#8A2A0B]">{t(problem)}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                <button type="submit" disabled={pending || !text.trim()} className={PRIMARY}>{pending ? t("saving") : t("save")}</button>
                <button type="button" disabled={pending} onClick={() => { setSkipped([...skipped, q.area]); setTyped(null); setSaved(null); setProblem(null); }} className={LINK}>{t("skip")}</button>
              </div>
            </form>
          ) : (
            <>
              <h2 className="m-0 text-lg font-bold">{left.length ? t("restHeading") : t("doneHeading")}</h2>
              <p className="mb-4 mt-1 text-[15px] text-[#4B5F57]">{published ? t("doneBodyPublic") : t("doneBody")}</p>
              {invite ?? <Link href={`/projects/${slug}`} className={PRIMARY}>{t("seePage")}</Link>}
              {left.length > 0 && <button type="button" onClick={() => setSkipped([])} className={`${LINK} mt-3`}>{t("showSkipped", { count: left.length })}</button>}
            </>
          )}
        </div>
      </section>

      <aside className="min-w-0 rounded-[28px] bg-white/90 p-6">
        <h2 className="m-0 text-base font-bold">{t("known")}</h2>
        <ul className="m-0 mt-3 flex list-none flex-col gap-3 p-0 text-sm">
          {[{ area: "dream" as const, state: "answered" as const, text: "" }, ...questions].map((x) => {
            const has = x.state === "answered";
            return (
              <li key={x.area} className="flex gap-2.5">
                <span aria-hidden className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${has ? "bg-[#115C43] text-white" : "border-2 border-[#8FA89C]"}`}>{has && <Check size={13} />}</span>
                <span className={`min-w-0 [overflow-wrap:anywhere] ${has ? "" : "text-[#4B5F57]"}`}>
                  {tGuide(`questions.${x.area}.area`)}
                  <span className="sr-only">{has ? t("srDone") : t("srOpen")}</span>
                  {x.state === "draft" && <span className="block">{t("hasDraft")}</span>}
                  {has && x.text && <span className="line-clamp-3 text-[#4B5F57]">{x.text}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 border-t border-[#D5E0DA] pt-3">
          <Link href={`/projects/${slug}/arbetsyta`} className={`${LINK} gap-1.5`}>{t("workspace")} <ArrowRight size={16} aria-hidden /></Link>
          {!published && <p className="mb-0 mt-2 flex gap-2 text-xs text-[#4B5F57]"><Lock size={14} className="shrink-0" aria-hidden />{t("private")}</p>}
        </div>
      </aside>
    </div>
  );
}
