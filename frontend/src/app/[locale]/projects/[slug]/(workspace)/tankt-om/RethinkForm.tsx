"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { DISPLAY, LEAD, LIGHT, MAIN, TITLE } from "@/components/resan/styles";
import { followUps, MAX_WORDS, RETHINK_HOW, RETHINK_TOKENS, rethinkShares, type RethinkHow } from "@/lib/rethinkRules";
import { writeRethink } from "./actions";
import RethinkStory, { BeforeAfter } from "./RethinkStory";

const FIELD = "mt-1.5 block w-full rounded-xl border border-[#7C8781] bg-white p-3 text-[16px] font-normal leading-relaxed text-dark-slate outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]";
const QUIET = "inline-flex min-h-11 items-center px-2 text-[15px] font-semibold text-[var(--c)] underline underline-offset-4";
const chip = (on: boolean) => `min-h-11 rounded-full px-4 text-[15px] font-semibold ${on ? "bg-[var(--c)] text-white" : "bg-white text-dark-slate ring-1 ring-dark-slate/30 hover:bg-[var(--t)]"}`;

/** Which document a text belongs to, so that the question can say where it is. */
const whereIs = (f: string) => (f.startsWith("valueProposition.") ? "vp" : f.startsWith("impactModel.") ? "impact" : /\.(earlyAdopters|alternatives)$/.test(f) ? "customer" : "canvas");

type Step = "believed" | "learned" | "texts" | "check" | "look";
type Words = { believed: string; learned: string; how: RethinkHow | null; insightById: string; chosen: string[]; after: Record<string, string> };

export default function RethinkForm({ slug, me, team, labels, values, choices, saved: wasSaved, open, taken }: {
  slug: string;
  me: string;
  team: { id: string; name: string | null }[];
  labels: Record<string, string>;
  values: Record<string, string>;
  choices: string[];
  /** Already changed in the canvas: what it said before. */
  saved: { field: string; before: string } | null;
  /** The project is public, and so is what is written here. */
  open: boolean;
  /** This phase has had its paid rethink this month. */
  taken: boolean;
}) {
  const t = useTranslations("Rethink");
  const router = useRouter();
  const [step, setStep] = useState<Step>("believed");
  // The texts as this person has seen them. A colleague's newer words, or the
  // person's own from another tab, are shown first and never written over unseen.
  const [seen, setSeen] = useState(values);
  const [saved, setSaved] = useState(wasSaved);
  const [w, setW] = useState<Words>({ believed: "", learned: "", how: null, insightById: me, chosen: saved ? [saved.field] : [], after: {} });
  const [asked, setAsked] = useState<{ field: string; because: string }[]>([]);
  const [at, setAt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<"changed" | "invalid" | "not_allowed" | "failed" | "account" | "opened">();
  const [busy, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, at]);

  const set = (x: Partial<Words>) => setW((v) => ({ ...v, ...x }));
  const before = (f: string) => (saved?.field === f ? saved.before : seen[f]);
  const after = (f: string) => w.after[f] ?? seen[f];
  const write = (f: string, text: string) => setW((v) => ({ ...v, after: { ...v.after, [f]: text } }));
  const differs = (f: string) => !!after(f).trim() && after(f).trim() !== before(f).trim();
  // Words already written for a question are shown again as a change, never as the text that is there.
  const go = (s: Step, i = 0, list = asked) => { moved.current = true; setError(undefined); setEditing(s === "check" && !!list[i] && differs(list[i].field)); setStep(s); setAt(i); };
  const drop = (f: string) => setW((v) => { const rest = { ...v.after }; delete rest[f]; return { ...v, after: rest, chosen: v.chosen.filter((x) => x !== f) }; });
  const look = (f: string) => setSeen((v) => ({ ...v, [f]: values[f] }));
  // One that disappeared since the page was opened can't be changed here.
  const chosen = w.chosen.filter((f) => values[f]);
  const newer = chosen.filter((f) => values[f] !== seen[f]);
  const n = { believed: 1, learned: 2, texts: 3 }[step as "believed"];
  const nameOf = (id: string) => (id === me ? t("you") : team.find((m) => m.id === id)?.name ?? "?");
  const shares = rethinkShares({ tokens: RETHINK_TOKENS, writtenById: me, insightById: w.insightById });
  const others = team.some((m) => m.id !== me && m.id !== w.insightById);

  const afterTexts = () => {
    const next = followUps(chosen, values);
    setAsked(next);
    go(next.length ? "check" : "look", 0, next);
  };
  const nextQuestion = () => (at + 1 < asked.length ? go("check", at + 1) : go("look"));
  const send = () => {
    setError(undefined);
    start(async () => {
      const res = await writeRethink(slug, {
        believed: w.believed, learned: w.learned, how: w.how ?? "", insightById: w.insightById, me, open,
        changes: chosen.map((f) => ({ field: f, seen: seen[f], after: after(f), saved: saved?.field === f })),
      }).catch(() => ({ ok: false as const, error: "failed" as const }));
      if (res.ok) return router.push(`/projects/${slug}/tankt-om/${res.id}?ny=1`);
      setError(res.error);
      if (res.error !== "invalid" && res.error !== "failed") router.refresh();
    });
  };

  const h1 = (text: string) => <h1 ref={heading} tabIndex={-1} className={`${TITLE} outline-none`}>{text}</h1>;
  const area = (label: ReactNode, value: string, change: (v: string) => void, max = MAX_WORDS, rows = 4) => (
    <label className="mt-5 block text-[16px] font-semibold text-dark-slate">{label}
      <textarea value={value} onChange={(e) => change(e.target.value)} rows={rows} maxLength={max} className={FIELD} />
    </label>
  );
  const edit = (f: string) => (
    <div key={f} className="border-t border-dark-slate/15 py-5">
      <h2 className={`${DISPLAY} text-[21px] leading-tight`}>{labels[f]}</h2>
      <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <div className="min-w-0"><p className="m-0 text-[14px] font-semibold text-dark-slate/80">{t("before")}</p><p className="m-0 mt-1.5 whitespace-pre-line text-[16px] leading-relaxed text-dark-slate/85 [overflow-wrap:anywhere]">{before(f)}</p></div>
        <label className="block min-w-0 text-[14px] font-semibold text-dark-slate/80">{t("now")}
          <textarea aria-label={t("nowFor", { text: labels[f] })} value={after(f)} onChange={(e) => write(f, e.target.value)} rows={5} maxLength={2000} className={FIELD} />
        </label>
      </div>
    </div>
  );
  const newerWords = newer.map((f) => (
    <section key={f} aria-label={labels[f]} className="mt-5 rounded-2xl bg-[#FFF1D6] px-5 py-4 text-[16px] text-dark-slate">
      <h2 className={`${DISPLAY} text-[20px] leading-tight`}>{t("newer", { text: labels[f] })}</h2>
      <p className="m-0 mt-2 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{values[f]}</p>
      <p className="m-0 mt-3 text-[14px] font-semibold text-dark-slate/80">{t("yourWords")}</p>
      <p className="m-0 mt-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{after(f)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => { write(f, after(f)); look(f); if (saved?.field === f) setSaved(null); setError(undefined); }} className={LIGHT}>{t("useMine")}</button>
        <button type="button" onClick={() => { drop(f); look(f); if (saved?.field === f) setSaved(null); if (chosen.length === 1) go("texts"); else setError(undefined); }} className={LIGHT}>{t("keepTheirs")}</button>
      </div>
    </section>
  ));
  const q = step === "check" ? asked[at] : undefined;

  return (
    <div className="max-w-[820px] pt-3 sm:px-2 sm:pt-5">
      {n && (
        <div role="img" aria-label={t("questionOf", { n })} className="mb-5 flex gap-2">
          {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= n ? "bg-[var(--c)]" : "bg-dark-slate/15"}`} />)}
        </div>
      )}

      {step === "believed" && (
        <form onSubmit={(e) => { e.preventDefault(); if (w.believed.trim()) go("learned"); }}>
          {h1(t("believedQ"))}
          {area(t("believedHint"), w.believed, (v) => set({ believed: v }), MAX_WORDS, 3)}
          {open && <p className="m-0 mt-2 text-[15px] text-dark-slate/85">{t("open")}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3"><button type="submit" disabled={!w.believed.trim()} className={`${MAIN} disabled:opacity-50`}>{t("next")}</button><Link href={`/projects/${slug}/${saved ? "lean-canvas" : "arbetsyta"}`} className={QUIET}>{t("cancel")}</Link></div>
        </form>
      )}

      {step === "learned" && (
        <form onSubmit={(e) => { e.preventDefault(); if (w.learned.trim() && w.how) go("texts"); }}>
          {h1(t("learnedQ"))}
          <fieldset className="m-0 mt-4 border-0 p-0">
            <legend className="p-0 text-[16px] font-semibold text-dark-slate">{t("howQ")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">{RETHINK_HOW.map((h) => <button key={h} type="button" aria-pressed={w.how === h} onClick={() => set({ how: h })} className={chip(w.how === h)}>{t(`how.${h}`)}</button>)}</div>
          </fieldset>
          {area(t("learnedHint"), w.learned, (v) => set({ learned: v }))}
          {team.length > 1 && (
            <fieldset className="m-0 mt-5 border-0 p-0">
              <legend className="p-0 text-[16px] font-semibold text-dark-slate">{t("whoQ")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">{[...team].sort((a, b) => Number(b.id === me) - Number(a.id === me)).map((m) => <button key={m.id} type="button" aria-pressed={w.insightById === m.id} onClick={() => set({ insightById: m.id })} className={chip(w.insightById === m.id)}>{m.id === me ? t("myself") : m.name ?? "?"}</button>)}</div>
            </fieldset>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3"><button type="submit" disabled={!w.learned.trim() || !w.how} className={`${MAIN} disabled:opacity-50`}>{t("next")}</button><button type="button" onClick={() => go("believed")} className={QUIET}>{t("back")}</button></div>
        </form>
      )}

      {step === "texts" && (
        <form onSubmit={(e) => { e.preventDefault(); if (chosen.length && !newer.length && chosen.every(differs)) afterTexts(); }}>
          {h1(t("textsQ"))}
          <p className={LEAD}>{t("textsHint")}</p>
          {saved && values[saved.field] && <p role="status" className="m-0 mt-4 rounded-2xl bg-[var(--t)] px-4 py-3 text-[16px] text-dark-slate">{t("alreadyIn", { text: labels[saved.field] })}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {[...choices, ...chosen.filter((f) => !choices.includes(f))].map((f) => <button key={f} type="button" aria-pressed={chosen.includes(f)} disabled={saved?.field === f} onClick={() => { if (!chosen.includes(f)) look(f); set({ chosen: chosen.includes(f) ? chosen.filter((x) => x !== f) : [...chosen, f] }); }} className={chip(chosen.includes(f))}>{labels[f]}</button>)}
          </div>
          {newerWords}
          <div className="mt-5">{chosen.map(edit)}</div>
          {chosen.length > 0 && !chosen.every(differs) && <p className="m-0 mt-1 text-[15px] text-dark-slate/85">{t("notYet", { texts: chosen.filter((f) => !differs(f)).map((f) => labels[f]).join(", ") })}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3"><button type="submit" disabled={!chosen.length || newer.length > 0 || !chosen.every(differs)} className={`${MAIN} disabled:opacity-50`}>{t("next")}</button><button type="button" onClick={() => go("learned")} className={QUIET}>{t("back")}</button></div>
        </form>
      )}

      {q && (
        <div>
          <p className="m-0 mb-1 text-[15px] font-semibold text-dark-slate/80">{t("ofMany", { n: at + 1, total: asked.length })}</p>
          {h1(t("stillQ"))}
          <p className={LEAD}>{t("because", { text: labels[q.because] })} {t(`where.${whereIs(q.field)}`)}</p>
          {editing ? <div className="mt-5">{edit(q.field)}</div> : (
            <div className="mt-5 border-t border-dark-slate/15 pt-5">
              <h2 className={`${DISPLAY} text-[21px] leading-tight`}>{labels[q.field]}</h2>
              <p className="m-0 mt-2 whitespace-pre-line text-[18px] leading-relaxed text-dark-slate [overflow-wrap:anywhere]">{after(q.field)}</p>
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {editing ? (
              <>
                <button type="button" disabled={!differs(q.field)} onClick={() => { set({ chosen: [...new Set([...chosen, q.field])] }); nextQuestion(); }} className={`${MAIN} disabled:opacity-50`}>{t("keepNew")}</button>
                <button type="button" onClick={() => { drop(q.field); nextQuestion(); }} className={QUIET}>{t("stillAfterAll")}</button>
              </>
            ) : (
              <>
                <button type="button" onClick={nextQuestion} className={MAIN}>{t("stillYes")}</button>
                <button type="button" onClick={() => setEditing(true)} className={LIGHT}>{t("stillNo")}</button>
              </>
            )}
          </div>
          <button type="button" onClick={() => (at > 0 ? go("check", at - 1) : go("texts"))} className={`${QUIET} mt-2`}>{t("back")}</button>
        </div>
      )}

      {step === "look" && (
        <div>
          {h1(t("lookQ"))}
          {newerWords}
          <RethinkStory believed={w.believed} learned={w.learned} how={w.how ?? "OTHER"} changed={chosen.map((f) => labels[f])} />
          <BeforeAfter changes={chosen.map((f) => ({ field: f, before: before(f), after: after(f) }))} labels={labels} />
          {taken ? <p className="m-0 mt-4 rounded-2xl bg-[var(--t)] px-4 py-3 text-[16px] leading-relaxed text-dark-slate">{t("atOnce")} {t("noTokens")}</p> : <>
          <h2 className={`${DISPLAY} mt-7 text-[23px] leading-tight`}>{t("tokensHeading", { n: RETHINK_TOKENS })}</h2>
          <p className="m-0 mt-1 text-[16px] text-dark-slate/85">{t("tokensSame")}</p>
          <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/10 p-0">
            {shares.map((s) => <li key={s.userId} className="flex justify-between gap-4 py-2.5 text-[16px] text-dark-slate"><span><b>{nameOf(s.userId)}</b> {t(`part.${s.part}`)}</span><b className="whitespace-nowrap">{s.tokens} TT</b></li>)}
          </ul>
          <p className="m-0 mt-4 rounded-2xl bg-[var(--t)] px-4 py-3 text-[16px] leading-relaxed text-dark-slate">{t("atOnce")} {t(others ? "paidWhenRead" : "paidWhenMore")} {t("oneAMonth")}</p>
          </>}
          {open && <p className="m-0 mt-3 text-[16px] text-dark-slate/85">{t("openAll")}</p>}
          {error && <p role="alert" className="m-0 mt-4 text-[16px] font-semibold text-[#A3260F]">{t(`error.${error}`)}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" disabled={busy || newer.length > 0 || !chosen.length} onClick={send} className={`${MAIN} disabled:opacity-50`}>{t(busy ? "saving" : "save")}</button><button type="button" onClick={() => go("texts")} className={QUIET}>{t("back")}</button></div>
        </div>
      )}

      {step !== "look" && (
        <section aria-labelledby="bra-att-veta" className="mt-10 border-t border-dark-slate/15 pt-5">
          <h2 id="bra-att-veta" className={`${DISPLAY} text-[20px] leading-tight`}>{t("know")}</h2>
          <ul className="m-0 mt-2 list-none space-y-2 p-0 text-[16px] leading-relaxed text-dark-slate/85"><li>{t("knowOld")}</li><li>{t("knowDream")}</li><li>{t("knowPolish")}</li></ul>
        </section>
      )}
    </div>
  );
}
