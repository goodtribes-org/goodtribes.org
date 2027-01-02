"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowUp, Check, Pencil } from "lucide-react";
import AgentFace from "@/components/ai/AgentFace";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { MAX_ANSWER_LENGTH } from "@/lib/dreamGuide";
import { TALK_AREAS, fixedAnswers, nextFixedAsk, soundsLikeCrisis, type TalkArea, type TalkKnown, type TalkMsg } from "@/lib/dreamTalkRules";
import { talkAboutDream } from "./talk-actions";

// The start of a project as a conversation (#984, Niklas's sketches
// 2026-12-25). The guide (DreamGuide.tsx) owns what is kept across logging in
// and tabs; this shows the talk and says what comes next. With the Coach on
// it answers; otherwise, or when it can't, fixed questions go on in the same
// conversation. Nothing is carried over but what the person has read and said
// yes to.

// "who": the one who doesn't want to drive the dream says whether their name goes with it.
export type TalkPhase = "talk" | "mirror" | "begin" | "who" | "final";
export type Intent = "lead" | "share" | "given" | "later";
const INTENTS = { begin: ["lead", "share", "later"], who: ["share", "given"] } as const satisfies Record<"begin" | "who", readonly Intent[]>;

export const PRIMARY = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#115C43] px-6 text-base font-semibold text-white hover:bg-[#0c4733] disabled:opacity-50";
export const QUIET = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#115C43] underline underline-offset-4";
const FIELD = "w-full rounded-2xl border border-[#7a938b] bg-white px-4 py-3 text-base leading-6 text-[#17302a]";

export default function DreamTalk({ msgs, setMsgs, draft, setDraft, phase, setPhase, known, setKnown, coach, paused, target, onIntent, notice, below, final, embedded = false }: {
  msgs: TalkMsg[];
  setMsgs: (m: TalkMsg[]) => void;
  /** What stands in the box, not said yet. */
  draft: string;
  setDraft: (v: string) => void;
  phase: TalkPhase;
  setPhase: (p: TalkPhase) => void;
  known: TalkKnown;
  setKnown: (k: TalkKnown) => void;
  /** The Coach can answer this person. Never for someone logged out. */
  coach: boolean;
  /** Two dreams to choose between: nothing goes on until that is settled. */
  paused: boolean;
  /** Shared to a challenge or a call: who drives it isn't asked. */
  target: boolean;
  onIntent: (i: Intent) => void;
  /** What this start is about (a challenge, a model), above the first box. */
  notice: ReactNode;
  below: ReactNode;
  final: ReactNode;
  /** On Förverkliga, under that page's own heading: smaller, and never the page's h1. */
  embedded?: boolean;
}) {
  const t = useTranslations("DreamTalk");
  const Heading = embedded ? "h2" : "h1";
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const step = useRef<HTMLDivElement>(null);
  const last = msgs.at(-1);
  // Also after a reload in the middle: whatever was said last gets its answer.
  const waiting = phase === "talk" && last?.from === "you";
  const fixed = !coach || msgs.some((m) => m.ask);

  useEffect(() => {
    if (!waiting || paused) return;
    let stale = false;
    const say = (m: Omit<TalkMsg, "from">) => setMsgs([...msgs, { from: "coach", ...m }]);
    async function answer() {
      if (soundsLikeCrisis(last!.text)) return say({ text: t("crisis"), kind: "crisis" });
      const a = fixed ? null : await talkAboutDream(msgs).catch(() => null);
      if (stale) return;
      if (a) {
        // Words that have to be exactly right are never the model's.
        say({ kind: a.kind, text: a.kind === "crisis" ? t("crisis") : a.kind === "save" ? t("save") : a.reply });
        if (a.kind === "mirror" || a.kind === "save") setKnown({ ...(msgs[0] ? { dream: msgs[0].text } : {}), ...a.known });
        if (a.kind === "mirror") setPhase("mirror");
        return;
      }
      await new Promise((r) => setTimeout(r, 700));
      if (stale) return;
      const next = nextFixedAsk(msgs);
      const switched = coach && !msgs.some((m) => m.ask) && msgs.length > 1 ? `${t("fixedFrom")} ` : "";
      if (next) return say({ ask: next, text: switched + t(`ask.${next}`) });
      const heard = fixedAnswers(msgs);
      if (!heard.dream) return say({ kind: "save", text: t("nothing") });
      setKnown(heard);
      say({ kind: "mirror", text: t("mirror") });
      setPhase("mirror");
    }
    void answer();
    return () => { stale = true; };
    // The conversation as it stands is what gets answered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs, waiting, paused]);

  useEffect(() => {
    if (!msgs.length || paused) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    step.current?.scrollIntoView?.({ block: phase === "talk" ? "nearest" : "center", behavior: calm ? "auto" : "smooth" });
    if (phase === "talk") input.current?.focus({ preventScroll: true });
    else step.current?.focus({ preventScroll: true });
  }, [msgs, phase, paused]);

  function send(text: string, said?: TalkMsg["said"]) {
    if (!text.trim() || waiting) return;
    setMsgs([...msgs, { from: "you", text: text.trim(), ...(said ? { said } : {}) }]);
    setDraft("");
  }
  const asked = phase === "begin" || phase === "who" ? phase : null;
  const words = (i: Intent, part: "title" | "body" | "said") => (asked === "who" ? t(`who.${i === "given" ? "given" : "share"}.${part}`) : t(`begin.${i === "given" ? "share" : i}.${part}`));
  function pick(i: Intent) {
    const said: TalkMsg = { from: "you", text: words(i, "said") };
    if (phase === "begin" && i === "share") {
      setMsgs([...msgs, said, { from: "coach", text: t("beforeWho") }]);
      return setPhase("who");
    }
    setMsgs([...msgs, said]);
    onIntent(i);
    setPhase("final");
  }

  // 1, 2 and 3 answer the question, as the numbers in the box show.
  useEffect(() => {
    if (!asked || paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = INTENTS[asked][Number(e.key) - 1];
      if (i) pick(i);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, paused, msgs]);

  const composer = (
    <form
      onSubmit={(e) => { e.preventDefault(); send(draft); }}
      onClick={(e) => { if (e.target === e.currentTarget) input.current?.focus(); }}
      className="cursor-text rounded-[28px] border border-[#7a938b] bg-white p-3 text-left shadow-sm focus-within:border-[#115C43] focus-within:ring-2 focus-within:ring-[#115C43]/25"
    >
      <label htmlFor="dream-talk" className="sr-only">{msgs.length ? t("yourAnswer") : t("title")}</label>
      <textarea
        id="dream-talk"
        ref={input}
        rows={msgs.length ? 2 : 4}
        maxLength={MAX_ANSWER_LENGTH}
        value={draft}
        placeholder={msgs.length ? t(last?.kind === "decline" ? "placeholderOther" : "placeholderAnswer") : t("placeholder")}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (msgs.length && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(draft); } }}
        className={`field-sizing-content block max-h-80 w-full resize-none bg-transparent px-3 pt-2 outline-none placeholder:text-[#5d716b] ${msgs.length ? "min-h-16 text-base leading-7" : "min-h-32 text-lg leading-8"}`}
      />
      <button type="submit" aria-label={t("send")} disabled={!draft.trim() || waiting} className="ml-auto mt-1 grid size-11 shrink-0 place-items-center rounded-full bg-[#115C43] text-white disabled:opacity-40"><ArrowUp size={20} aria-hidden /></button>
    </form>
  );

  // The whole way from the start (test journey 1): where we are and what is left.
  const way = (["tell", "right", "choose", "finish"] as const).filter((s) => !(target && s === "choose"));
  const here = way.indexOf(phase === "talk" ? "tell" : phase === "mirror" ? "right" : phase === "final" ? "finish" : "choose");
  const steps = (
    <ol aria-label={t("steps.label")} className="m-0 flex list-none justify-between p-0">
      {way.map((s, i) => (
        <li key={s} aria-current={i === here ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
          {i > 0 && <span aria-hidden className={`absolute right-[calc(50%+18px)] top-[13px] h-0.5 w-[calc(100%-36px)] ${i <= here ? "bg-[#115C43]" : "bg-[#B9CBC3]"}`} />}
          <span aria-hidden className={`grid size-7 place-items-center rounded-full text-sm font-bold ${i <= here ? "bg-[#115C43] text-white" : "border-2 border-[#8FA89C] bg-white text-[#4d635c]"}`}>{i < here ? <Check size={15} /> : i + 1}</span>
          <span className={`whitespace-nowrap text-[13px] leading-tight sm:text-sm ${i === here ? "font-bold text-[#17302a]" : "text-[#4d635c]"}`}>{t(`steps.${s}`)}{i < here && <span className="sr-only">{t("steps.done")}</span>}</span>
        </li>
      ))}
    </ol>
  );

  if (!msgs.length && phase === "talk") {
    return (
      <section className={`mx-auto max-w-2xl text-center ${embedded ? "pt-2" : "pt-4 sm:pt-10"}`}>
        {!embedded && <img src="/agents/coachen-figur.webp" alt="" width={699} height={468} className="mx-auto h-auto w-32 sm:w-36" />}
        <Heading className={`${newHomeDisplayFont.className} m-0 mt-4 font-bold text-[#17302a] ${embedded ? "text-3xl sm:text-4xl" : "text-3xl sm:text-5xl"}`}>{t("title")}</Heading>
        <p className="mx-auto mb-0 mt-3 max-w-md text-lg leading-7 text-[#33504a]">{t("intro")}</p>
        {notice}
        <div className="mx-auto mt-6 max-w-lg">{steps}</div>
        <div className="mt-6">{composer}</div>
        <p className="mx-auto mb-0 mt-3 max-w-md text-sm text-[#33504a]">{t(coach ? "whoReads" : "whoReadsFixed")}</p>
        {below}
      </section>
    );
  }

  const canStop = msgs.filter((m) => m.from === "you").length > 1;
  const readBack = phase === "mirror";
  const label = (a: TalkArea) => t(`parts.${a}`);
  return (
    <section aria-label={t("label")} className="mx-auto max-w-3xl rounded-[28px] bg-white p-5 shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-9">
      <Heading className="sr-only">{t("label")}</Heading>
      <div className="flex items-center gap-3 border-b border-[#17302a]/10 pb-4">
        <AgentFace role="coach" size={44} />
        <div>
          <p className="m-0 font-semibold text-[#17302a]">{t("coach")}</p>
          <p className="m-0 text-xs text-[#4d635c]">{t("private")}</p>
        </div>
      </div>
      <div className="sticky top-0 z-10 -mx-5 rounded-b-2xl bg-white px-5 py-4 sm:-mx-9 sm:px-9">{steps}</div>
      <div role="log" aria-live="polite" className="mt-6 flex flex-col gap-5">
        {msgs.map((m, i) => m.from === "you" ? (
          <p key={i} className="m-0 ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-3xl rounded-br-md bg-[#D5ECDD] px-5 py-3 text-base leading-7 text-[#17302a] [overflow-wrap:anywhere]">{m.text}</p>
        ) : (
          <div key={i} className="flex max-w-[92%] items-end gap-2.5">
            <AgentFace role="coach" size={36} />
            <p className="m-0 whitespace-pre-line rounded-3xl rounded-bl-md bg-[#DCEBF7] px-5 py-3 text-base leading-7 text-[#17302a]"><span className="sr-only">{t("coach")}: </span>{m.text}</p>
          </div>
        ))}
        {waiting && (
          <div className="flex items-end gap-2.5">
            <AgentFace role="coach" size={36} />
            <p className="m-0 rounded-3xl rounded-bl-md bg-[#DCEBF7] px-5 py-3 text-base leading-7 text-[#33504a]"><span className="motion-safe:animate-pulse">{t("reading")}</span></p>
          </div>
        )}
      </div>

      <div ref={step} tabIndex={-1} className="scroll-mb-24 outline-none">
        {phase === "talk" && !waiting && (last?.kind === "crisis" ? (
          <button type="button" className={`${QUIET} mt-4`} onClick={() => setMsgs([...msgs, { from: "coach", ask: "dream", text: t("afterCrisis") }])}>{t("goOn")}</button>
        ) : (
          <div className="mt-6">
            {composer}
            <div className="mt-2 flex flex-wrap gap-x-5">
              {last?.kind !== "decline" && last?.kind !== "save" && <button type="button" onClick={() => send(t("unknown"), "unknown")} className={QUIET}>{t("unknown")}</button>}
              {canStop && last?.kind !== "decline" && last?.kind !== "save" && <button type="button" onClick={() => send(t("enough"), "enough")} className={QUIET}>{t("enough")}</button>}
              {(last?.kind === "save" || last?.kind === "care") && (known.dream || msgs[0]?.text) && last.text !== t("nothing") && (
                <button
                  type="button"
                  className={QUIET}
                  onClick={() => { if (!known.dream) setKnown({ ...known, dream: msgs[0].text }); pick("later"); }}
                >
                  {t("saveForLater")}
                </button>
              )}
            </div>
          </div>
        ))}

        {readBack && (
          <div className="mt-5 rounded-3xl bg-[#EAF3FA] p-5 sm:p-7">
            {TALK_AREAS.filter((a) => editing || known[a]?.trim()).map((a) => (
              <div key={a} className="mb-4 last:mb-0">
                <p className="m-0 mb-0.5 text-sm font-bold text-[#1F5A82]">{label(a)}</p>
                {editing ? (
                  <textarea aria-label={label(a)} rows={2} maxLength={MAX_ANSWER_LENGTH} value={known[a] ?? ""} onChange={(e) => setKnown({ ...known, [a]: e.target.value })} className={`${FIELD} field-sizing-content`} />
                ) : (
                  <p className={`m-0 whitespace-pre-line text-[#17302a] [overflow-wrap:anywhere] ${a === "dream" ? `${newHomeDisplayFont.className} font-bold ${known.dream!.length > 160 ? "text-lg leading-7" : "text-2xl leading-8"}` : "text-base leading-7"}`}>{known[a]}</p>
                )}
              </div>
            ))}
            <p className="mb-0 mt-4 text-sm text-[#33504a]">{t("onlyThis")}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                className={PRIMARY}
                disabled={!known.dream?.trim()}
                onClick={() => {
                  setEditing(false);
                  // The words may have been changed since anyone read them.
                  if (soundsLikeCrisis(TALK_AREAS.map((a) => known[a] ?? "").join("\n"))) {
                    setMsgs([...msgs, { from: "coach", kind: "crisis", text: t("crisis") }]);
                    return setPhase("talk");
                  }
                  setMsgs([...msgs, { from: "you", text: t("rightSaid") }, ...(target ? [] : [{ from: "coach" as const, text: t("beforeBegin") }])]);
                  if (target) onIntent("share");
                  setPhase(target ? "final" : "begin");
                }}
              >
                <Check size={18} aria-hidden />{t("right")}
              </button>
              {!editing && <button type="button" className={QUIET} onClick={() => setEditing(true)}><Pencil size={15} aria-hidden />{t("change")}</button>}
            </div>
          </div>
        )}

        {asked && (
          <div key={asked} role="group" aria-labelledby="dream-begin" className="mt-7 overflow-hidden rounded-3xl border-2 border-[#115C43] bg-white shadow-lg">
            <h2 id="dream-begin" className={`${newHomeDisplayFont.className} m-0 px-5 pb-4 pt-5 text-2xl font-bold leading-8 text-[#17302a] sm:px-7 sm:pt-6`}>{t(`${asked}.title`)}</h2>
            {INTENTS[asked].map((i, n) => (
              <button key={i} type="button" onClick={() => pick(i)} className="flex w-full items-center gap-4 border-t border-[#17302a]/15 px-5 py-4 text-left hover:bg-[#E3F2E9] focus-visible:bg-[#E3F2E9] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#115C43] sm:px-7">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#D5ECDD] text-base font-bold text-[#115C43]">{n + 1}</span>
                <span><span className="block text-lg font-bold leading-6 text-[#17302a]">{words(i, "title")}</span><span className="block text-base leading-6 text-[#33504a]">{words(i, "body")}</span></span>
              </button>
            ))}
          </div>
        )}

        {phase === "who" && <button type="button" className={`${QUIET} mt-2`} onClick={() => { setMsgs(msgs.slice(0, -2)); setPhase("begin"); }}>{t("otherChoice")}</button>}

        {phase === "final" && final}
      </div>
    </section>
  );
}
