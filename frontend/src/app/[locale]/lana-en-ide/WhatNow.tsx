"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Copy, HandHeart, Sprout } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import DraftLimitNotice from "@/components/DraftLimitNotice";
import { PILL, PILL_DARK } from "@/components/listsida/styles";
import { MAX_CHANGE, MAX_NAME, MAX_PLACE, type Level, cleanChange, cleanName, cleanPlace } from "@/lib/borrowIdeas";
import type { OwnDraft } from "@/lib/draftLimit";
import { startIdea } from "./actions";

type Choice = "same" | "join" | "own";
type Props = { id: string; title: string; origin: string; level: Level; copy: boolean; join: { label: string; url: string }[]; good: string[]; tasks: { title: string; time: string }[]; loggedIn: boolean; display: string };
const FIELD = "w-full rounded-[18px] border border-[#8C968F] bg-white px-5 py-4 text-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-seagrass";

// The ways on from an idea: do the same, join what exists, or build on it.
// What someone wrote waits in this browser while they log in, never in the address.
export default function WhatNow({ id, title, origin, level, copy, join, good, tasks, loggedIn, display }: Props) {
  const t = useTranslations("BorrowIdeas");
  const locale = useLocale();
  const router = useRouter();
  const key = `gt:borrow:${id}`;
  const ownName = t("ownName", { title }).slice(0, MAX_NAME);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState(ownName);
  const [shown, setShown] = useState(false);
  const [drafts, setDrafts] = useState<OwnDraft[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const clean = choice === "same" ? cleanPlace(text) : cleanChange(text);

  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(key) ?? "null") as { choice?: string; text?: unknown; name?: unknown } | null;
      if (kept?.choice !== "own" && !(kept?.choice === "same" && copy)) return;
      const keptText = kept.choice === "same" ? cleanPlace(kept.text) : cleanChange(kept.text);
      if (!keptText) return;
      setChoice(kept.choice);
      setText(keptText);
      setName(cleanName(kept.name) || ownName);
      setShown(true);
    } catch { /* nothing readable kept: the question is asked again */ }
  }, [key, copy, ownName]);

  const forget = () => { try { localStorage.removeItem(key); } catch { /* nothing kept */ } };
  const reset = () => { setShown(false); setDrafts(null); setFailed(false); forget(); };
  const pick = (c: Choice) => {
    if (c === choice) return;
    reset();
    setText("");
    setChoice(c);
    requestAnimationFrame(() => field.current?.focus());
  };
  const login = () => {
    try { localStorage.setItem(key, JSON.stringify({ choice, text: clean, name })); } catch { /* asked again afterwards */ }
    router.push(`/login?callbackUrl=${encodeURIComponent(`/${locale}/lana-en-ide/${id}#vidare`)}`);
  };
  const start = () => {
    if (!choice) return;
    if (!loggedIn) return login();
    setFailed(false);
    startTransition(async () => {
      try {
        const r = await startIdea(id, { way: choice, text: clean, name });
        if ("slug" in r) { forget(); router.push(`/projects/${r.slug}/arbetsyta`); }
        else if ("draftLimit" in r) setDrafts(r.draftLimit);
        else if (r.error === "login") login();
        else setFailed(true);
      } catch { setFailed(true); }
    });
  };

  const choices = [
    ...(copy ? [{ k: "same" as const, Icon: Copy, name: t(level === "idea" ? "way.first" : "way.same"), text: t(level === "idea" ? "choice.first" : "choice.same") }] : []),
    ...(join.length ? [{ k: "join" as const, Icon: HandHeart, name: t("way.join"), text: t("choice.join") }] : []),
    { k: "own" as const, Icon: Sprout, name: t("way.own"), text: t("choice.own") },
  ];
  return (
    <section id="vidare" className="mt-12 scroll-mt-24 rounded-[24px] bg-[#DDF0CF] p-6 sm:p-10">
      <h2 className={`${display} text-[30px] font-extrabold leading-tight sm:text-[38px]`}>{t("whatNow")}</h2>
      <div className={`mt-6 grid gap-4 md:grid-cols-2 ${choices.length === 3 ? "lg:grid-cols-3" : ""}`}>
        {choices.map(({ k, Icon, name: label, text: body }) => (
          <button key={k} type="button" disabled={busy} aria-pressed={choice === k} onClick={() => pick(k)} className={`flex items-start gap-4 rounded-[20px] border-[3px] bg-white p-6 text-left focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-seagrass ${choice === k ? "border-seagrass" : "border-transparent hover:border-[#A9CF90]"}`}>
            <Icon className="mt-1 h-7 w-7 shrink-0 text-seagrass" aria-hidden />
            <span><span className="block text-2xl font-extrabold">{label}</span><span className="mt-1 block text-lg leading-snug">{body}</span></span>
          </button>
        ))}
      </div>

      {choice === "join" && (
        <div className="mt-7 rounded-[20px] bg-white p-6 sm:p-8">
          <h3 className="text-xl font-extrabold">{t("joinHere")}</h3>
          <ul className="mt-3 grid justify-items-start gap-3">{join.map((j) => <li key={j.url}><a href={j.url} target="_blank" rel="noopener noreferrer" className={`${PILL} ${PILL_DARK} gap-2`}>{j.label}<ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden /></a></li>)}</ul>
          <p className="mt-4 text-lg leading-relaxed">{t("joinNote")}</p>
        </div>
      )}

      {(choice === "same" || choice === "own") && !shown && (
        <form key={choice} className="mt-7 max-w-[680px]" onSubmit={(e) => { e.preventDefault(); if (!clean) return; setText(clean); setShown(true); requestAnimationFrame(() => heading.current?.focus()); }}>
          <label htmlFor="borrow-text" className="text-xl font-extrabold">{t(choice === "same" ? "where" : "different")}</label>
          <div className="mt-3">
            {choice === "same"
              ? <input ref={field} id="borrow-text" required maxLength={MAX_PLACE} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeExample")} className={FIELD} />
              : <textarea ref={field} id="borrow-text" required rows={3} maxLength={MAX_CHANGE} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("differentExample")} className={FIELD} />}
          </div>
          <button className={`${PILL} ${PILL_DARK} mt-4`}>{t("show")}</button>
        </form>
      )}

      {(choice === "same" || choice === "own") && shown && (
        <div className="mt-7 rounded-[20px] bg-white p-6 sm:p-8">
          <h3 ref={heading} tabIndex={-1} className={`${display} break-words text-[28px] font-extrabold leading-tight outline-none sm:text-[34px]`}>{choice === "same" ? t("titleIn", { title, place: clean }) : t("yourIdea")}</h3>
          {choice === "own" && <p className="mt-3 break-words text-xl leading-relaxed">{clean}</p>}
          <p className="mt-3 inline-block rounded-2xl bg-[#EDF0EC] px-4 py-2 text-base font-semibold">{t("basis", { origin })}</p>
          {choice === "own" && (
            <div className="mt-6 max-w-[560px]">
              <label htmlFor="borrow-name" className="text-lg font-extrabold">{t("name")}</label>
              <input id="borrow-name" required maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} className={`${FIELD} mt-2`} />
              <p className="mt-1.5 text-base text-[#4A514D]">{t("nameNote")}</p>
            </div>
          )}
          <h4 className="mt-6 text-lg font-extrabold">{t("begin")}</h4>
          <ol className="mt-3 grid gap-3">
            {tasks.map((x, i) => (
              <li key={x.title} className="flex items-center justify-between gap-3 rounded-2xl bg-[#EDF0EC] p-4 text-lg font-semibold">
                <span className="flex min-w-0 items-center gap-3"><span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-seagrass text-base text-white">{i + 1}</span>{x.title}</span>
                <span className="shrink-0 text-base font-normal text-[#4A514D]">{x.time}</span>
              </li>
            ))}
          </ol>
          {choice === "own" && <><h4 className="mt-6 text-lg font-extrabold">{t("good")}</h4><ul className="mt-2 list-disc space-y-1.5 pl-6 text-lg leading-snug">{good.map((s) => <li key={s}>{s}</li>)}</ul></>}
          <p className="mt-6 text-lg">{t("private")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={start} disabled={busy || (choice === "own" && !cleanName(name))} className={`${PILL} ${PILL_DARK} disabled:opacity-60`}>{busy ? t("starting") : loggedIn ? t("start") : t("loginAndStart")}</button>
            <button type="button" disabled={busy} onClick={() => { reset(); requestAnimationFrame(() => field.current?.focus()); }} className="min-h-11 text-base font-semibold underline underline-offset-4">{t(choice === "same" ? "changePlace" : "changeText")}</button>
          </div>
          {!loggedIn && <p className="mt-3 text-base text-[#4A514D]">{t("loginNote")}</p>}
          {failed && <p role="alert" className="mt-3 text-base font-semibold text-watermelon">{t("failed")}</p>}
          {drafts && <div className="mt-5"><DraftLimitNotice drafts={drafts} newTab /></div>}
        </div>
      )}
    </section>
  );
}
