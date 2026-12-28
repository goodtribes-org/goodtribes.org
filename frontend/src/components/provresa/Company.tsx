"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname as useFullPath } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { type JourneyState, LAST, MAX_TEXT, QUESTIONS } from "@/lib/testJourneyRules";
import { keepToken, tellAndLeave, tellServer } from "./client";
import { Bubble, GREEN, LINE, LINK, QUIET } from "./look";

type View = "do" | "stuck" | "hint" | "ask";
const draftKey = (token: string) => `gt:provresa-text:${token}`;

/** The coach walks along: the thing to do, "Klar", "Jag fastnade" and the questions after. */
export default function Company({ token }: { token: string }) {
  const t = useTranslations("TestJourney");
  const path = useFullPath();
  const router = useRouter();
  const [state, setState] = useState<JourneyState | null>(null);
  const [view, setView] = useState<View>("do");
  const [text, setText] = useState("");
  const [small, setSmall] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const talk = useRef<HTMLDivElement>(null);
  const own = /^\/(sv|en)\/provresa\//.test(path) || path.startsWith("/provresa/");

  useEffect(() => {
    let on = true;
    void tellServer(token, { op: "state" }).then((r) => {
      if (!on) return;
      if ("state" in r && r.state.started && !r.state.done) {
        setState(r.state);
        // A reload in the middle of the questions goes on with them.
        if (r.state.question > 0 || r.state.task === LAST) setView("ask");
        try { setText(sessionStorage.getItem(draftKey(token)) ?? ""); } catch { /* Then they write it again. */ }
      } else if (!("error" in r) || r.error === "gone") keepToken(null);
    });
    return () => { on = false; };
  }, [token]);

  // Which page and for how long, only while the tab is looked at and only with a yes.
  const task = state?.task ?? 0;
  const counts = !!state?.watch && !own && task < LAST;
  useEffect(() => {
    if (!counts) return;
    let from = document.hidden ? 0 : Date.now(), spent = 0;
    const seen = () => { if (document.hidden) { if (from) spent += Date.now() - from; from = 0; } else if (!from) from = Date.now(); };
    const tell = () => { if (from) spent += Date.now() - from; from = document.hidden ? 0 : Date.now(); const seconds = Math.round(spent / 1000); spent = 0; if (seconds > 0) tellAndLeave(token, { op: "page", path, seconds, task }); };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pagehide", tell);
    return () => { document.removeEventListener("visibilitychange", seen); window.removeEventListener("pagehide", tell); tell(); };
  }, [counts, path, task, token]);

  // The page leaves room for the box, like it does for the personal bar.
  const shown = !!state && !own;
  useEffect(() => {
    const el = box.current;
    if (!shown || !el) return;
    const set = () => document.documentElement.style.setProperty("--test-journey-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); document.documentElement.style.removeProperty("--test-journey-h"); };
  }, [shown]);

  // On a phone the page gets the room once the person walks on or writes on it.
  const seenPath = useRef(path);
  useEffect(() => {
    if (!shown) return;
    const shrink = () => { if (window.innerWidth < 768) setSmall(true); };
    if (seenPath.current !== path) { seenPath.current = path; shrink(); }
    const onFocus = (e: FocusEvent) => { if (e.target instanceof HTMLElement && e.target.matches("input, textarea, [contenteditable=true]") && !box.current?.contains(e.target)) shrink(); };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, [path, shown]);

  if (!state || own) return null;
  const last = state.task === LAST;
  const write = (v: string) => { setText(v); try { sessionStorage.setItem(draftKey(token), v); } catch { /* Kept on the screen. */ } };
  const go = (v: View) => { write(""); setFailed(false); setSmall(false); setView(v); setTimeout(() => talk.current?.focus(), 30); };
  const say = async (body: Record<string, unknown>, then: (s: JourneyState) => void) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const r = await tellServer(token, body);
    setBusy(false);
    if ("error" in r) { if (r.error === "gone") keepToken(null); else setFailed(true); return; }
    setState(r.state);
    if (r.state.done) { try { sessionStorage.removeItem(draftKey(token)); } catch { /* Gone with the tab. */ } keepToken(null); router.push(`/provresa/${token}`); return; }
    then(r.state);
  };
  const answer = (skip: boolean) => say({ op: "answer", task: state.task, question: state.question, text: skip ? "" : text }, (s) => go(s.question === 0 && s.task < LAST ? "do" : "ask"));
  const k = `${state.task}` as "0" | "1" | "2";
  const buttons = <div className="flex flex-wrap gap-2.5"><button type="button" onClick={() => go("ask")} className={GREEN}>{t("done")}</button><button type="button" onClick={() => go("stuck")} className={LINE}>{t("stuck")}</button></div>;
  const question = view === "stuck" ? t("stuckAsk") : t(`ask.${state.task}_${state.question}` as "ask.0_0");

  return (
    <>
      <style>{`body:has([data-test-journey]) .coach-dock-corner{display:none}@media(max-width:767px){body:has([data-test-journey]){padding-bottom:calc(var(--personal-bar-h,0px) + var(--test-journey-h,0px))}}`}</style>
      <aside ref={box} data-test-journey aria-label={t("coach")} style={{ bottom: "var(--personal-bar-h, 0px)" }} className="fixed inset-x-0 z-[57] max-h-[70dvh] overflow-y-auto border-t border-[#C9D9D1] bg-[#F1F7FC] p-4 text-[#1B2F2A] shadow-[0_-10px_30px_rgba(20,60,90,.16)] md:inset-x-auto md:!bottom-4 md:right-4 md:w-[380px] md:rounded-[26px] md:border md:p-5 md:shadow-[0_16px_44px_rgba(20,60,90,.28)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className={`m-0 text-[15px] font-semibold ${QUIET}`}>{last ? t("lastOf", { n: state.question + 1, of: QUESTIONS[LAST] }) : t("taskOf", { n: state.task + 1, name: t(`name.${k}`) })}</p>
          {view === "do" && !last && <button type="button" aria-expanded={!small} onClick={() => setSmall(!small)} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-semibold text-[#115C43]">{small ? t("bigger") : t("smaller")}{small ? <ChevronUp aria-hidden size={18} /> : <ChevronDown aria-hidden size={18} />}</button>}
        </div>
        <div ref={talk} tabIndex={-1} className="outline-none">
          {view === "do" && !last ? <>{!small && <div className="mb-3"><Bubble>{t(`do.${k}`)}</Bubble></div>}{buttons}</>
            : view === "hint" && !last ? <><Bubble>{t(`hint.${k}`)}</Bubble><div className="mt-3 flex flex-wrap gap-2.5"><button type="button" onClick={() => go("do")} className={GREEN}>{t("again")}</button><button type="button" onClick={() => go("ask")} className={LINE}>{t("on")}</button></div></>
            : <>
              <Bubble>{question}</Bubble>
              <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; if (view === "stuck") void say({ op: "stuck", path, task: state.task, text }, () => go("hint")); else void answer(false); }}>
                <textarea aria-label={question} rows={2} maxLength={MAX_TEXT} value={text} onChange={(e) => write(e.target.value)} placeholder={t("placeholder")} className="field-sizing-content block max-h-[30dvh] min-h-20 w-full rounded-2xl border border-[#7F958B] bg-white p-3.5 text-[17px] leading-7 placeholder:text-[#5d6f69]" />
                <div className="mt-2.5 flex flex-wrap items-center gap-x-5"><button type="submit" disabled={busy || !text.trim()} className={GREEN}>{t("answer")}</button><button type="button" disabled={busy} onClick={() => (view === "stuck" ? go("do") : void answer(true))} className={LINK}>{view === "stuck" ? t("back") : t("skip")}</button></div>
              </form>
            </>}
        </div>
        {failed && <p role="alert" className="m-0 mt-2 text-[15px] font-bold text-[#A33B00]">{t("failed")}</p>}
        {!small && !last && <button type="button" disabled={busy} onClick={() => void say({ op: "stop" }, () => go("ask"))} className={`${LINK} mt-1`}>{t("stop")}</button>}
      </aside>
    </>
  );
}
