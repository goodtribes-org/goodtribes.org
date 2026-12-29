"use client";

// "Be om AI-hjälp" on a card (#1071): one place for the one who asks, the one
// whose AI helps and the rest of the team, each seeing their own next step.
// The rules are in lib/aiHelp.ts; this only shows and sends.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { loadAiHelp, stepAiHelp, type AiHelpAnswer, type AiHelpStep } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/ai-help-actions";
import { ANSWER_DAYS, briefAsText, MATERIAL_MAX, NEED_MAX, NOTE_MAX, TEXT_MAX } from "@/lib/aiHelpRules";
import type { AiHelpView, Held } from "@/lib/aiHelp";

const INK = "text-[#1D2B26]";
const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[16px] font-bold disabled:opacity-50";
const SOLID = `${BTN} bg-[var(--c)] text-white hover:opacity-90`;
const LINE = `${BTN} border-2 border-[var(--c)] bg-white text-[var(--c)] hover:bg-[var(--t)]`;
const FIELD = "w-full min-w-0 rounded-xl border border-[#8B9891] bg-white px-3 py-2.5 text-[16px] font-normal text-[#1D2B26]";
const P = `m-0 text-[16px] leading-relaxed ${INK}`;
const SMALL = "m-0 text-[15px] leading-snug text-[#47524D]";

export default function CardAiHelp({ cardId, canAsk }: { cardId: string; canAsk: boolean }) {
  const t = useTranslations("CardAiHelp");
  const [state, setState] = useState<AiHelpAnswer["state"]>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(() => loadAiHelp(cardId).then((a) => setState(a.state)).catch(() => {}), [cardId]);
  useEffect(() => {
    void load();
    // The AI hands in from its own program: look again when the person is back.
    const back = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  async function step(s: AiHelpStep): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(undefined);
    const res = await stepAiHelp(cardId, s).catch(() => null);
    setBusy(false);
    if (!res) { setError(t("e_failed")); return false; }
    setState(res.state);
    if (res.error) { setError(t(`e_${res.error}`)); return false; }
    return true;
  }

  if (!state) return null;
  const h = state.help;
  const over = !h || ["SAVED", "DECLINED", "CLOSED"].includes(h.status);
  if (!h && !canAsk) return null;

  return (
    <section aria-label={t("title")} className="grid gap-3 rounded-2xl bg-[#F4F7F5] p-4 sm:p-5">
      <h3 className={`m-0 flex items-center gap-2 text-[19px] font-bold ${INK}`}><Sparkles aria-hidden className="h-5 w-5 text-[var(--c)]" />{t("title")}</h3>
      {/* Only a new version starts the fields over: what someone has written stays. */}
      {h && <Request key={`${h.id}:${h.version}`} h={h} busy={busy} step={step} reload={load} />}
      {state.saved && <details className="rounded-xl bg-white px-3.5"><summary className={`min-h-11 cursor-pointer py-2.5 text-[15px] font-bold ${INK}`}>{t("savedBefore")}</summary><p className={`${P} whitespace-pre-wrap break-words pb-3.5`}>{state.saved}</p></details>}
      {over && canAsk && (asking
        ? <AskForm busy={busy} onCancel={() => { setAsking(false); setError(undefined); }} onAsk={async (s) => { if (await step(s)) setAsking(false); }} />
        : <>
            {!h && <p className={P}>{t("intro")}</p>}
            <div><button type="button" onClick={() => setAsking(true)} className={LINE}>{t(h ? "askAgain" : "ask")}</button></div>
          </>)}
      <p role="alert" className="m-0 text-[15px] font-semibold text-[#A32D2D] empty:hidden">{error}</p>
    </section>
  );
}

function AskForm({ busy, onAsk, onCancel }: { busy: boolean; onAsk: (s: AiHelpStep) => void; onCancel: () => void }) {
  const t = useTranslations("CardAiHelp");
  const [need, setNeed] = useState("");
  const [material, setMaterial] = useState("");
  const [links, setLinks] = useState("");
  const [days, setDays] = useState<number>(1);
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onAsk({ do: "ask", need, material, links, days }); }}>
      <Label text={t("need")} hint={t("needHint")}><textarea required maxLength={NEED_MAX} rows={3} value={need} onChange={(e) => setNeed(e.target.value)} className={FIELD} /></Label>
      <Label text={t("material")} hint={t("materialHint")}><textarea maxLength={MATERIAL_MAX} rows={4} value={material} onChange={(e) => setMaterial(e.target.value)} className={FIELD} /></Label>
      <Label text={t("links")} hint={t("linksHint")}><textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} className={FIELD} /></Label>
      <Label text={t("when")}><select value={days} onChange={(e) => setDays(Number(e.target.value))} className={FIELD}>{ANSWER_DAYS.map((d) => <option key={d} value={d}>{t("days", { count: d })}</option>)}</select></Label>
      <p className={SMALL}>{t("shared")}</p>
      <div className="flex flex-wrap gap-2"><button disabled={busy} className={SOLID}>{t("ask")}</button><button type="button" onClick={onCancel} className={LINE}>{t("cancel")}</button></div>
    </form>
  );
}

function Request({ h, busy, step, reload }: { h: AiHelpView; busy: boolean; step: (s: AiHelpStep) => Promise<boolean>; reload: () => void }) {
  const t = useTranslations("CardAiHelp");
  const locale = useLocale();
  const [text, setText] = useState(h.text ?? "");
  // The draft as it was when the person last saw it. A check can change it while
  // they write: then they compare the two and choose before anything is sent.
  const theirs = h.text ?? "";
  const [seen, setSeen] = useState(theirs);
  if (theirs !== seen && (text === seen || text.trim() === theirs.trim())) { setSeen(theirs); setText(theirs); }
  const choose = theirs !== seen && text !== seen && text.trim() !== theirs.trim();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [copied, setCopied] = useState<"text" | "brief">();
  const { id, version } = h;
  const who = (name: string | null) => name ?? t("someone");
  const when = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" }).format(new Date(h.answerBy));
  const giveBack = (held: Held) => <button type="button" disabled={busy} onClick={() => void step({ do: "release", id, version, held })} className={LINE}>{t("release")}</button>;
  const copy = (s: string, what: "text" | "brief") => void navigator.clipboard?.writeText(s).then(() => setCopied(what));

  let body: ReactNode;
  if (h.status === "SAVED") {
    body = <><p className={`${P} font-semibold`}>{t("savedTitle")}</p><p className={SMALL}>{t("savedText")}</p><Text>{h.text}</Text><Said h={h} /><div><button type="button" onClick={() => copy(h.text ?? "", "text")} className={LINE}>{copied === "text" ? t("copied") : t("copyText")}</button></div></>;
  } else if (h.status === "DECLINED" || h.status === "CLOSED") {
    body = <p className={P}>{t(h.status === "DECLINED" ? "declined" : "closed")}</p>;
  } else if (h.status === "SENT") {
    body = h.isAsker ? (
      <>
        <p className={`${P} font-semibold`}>{t("readTitle")}</p>
        <div className="grid gap-2 rounded-xl bg-white p-3.5"><p className={`${SMALL} whitespace-pre-wrap break-words`}><strong>{t("youAsked")}</strong> {h.changeNote ?? h.need}</p><Material h={h} /></div>
        <Text>{h.text}</Text>
        <Said h={h} />
        {open ? (
          <div className="grid gap-3">
            <Label text={t("missingLabel")}><textarea autoFocus rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} className={FIELD} /></Label>
            <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !note.trim()} onClick={() => void step({ do: "answer", id, version, answer: "missing", note })} className={SOLID}>{t("missingSend")}</button><button type="button" onClick={() => setOpen(false)} className={LINE}>{t("cancel")}</button></div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void step({ do: "answer", id, version, answer: "save" })} className={SOLID}>{t("save")}</button>
            {h.mayAskAgain && <button type="button" disabled={busy} onClick={() => setOpen(true)} className={LINE}>{t("missing")}</button>}
            <button type="button" disabled={busy} onClick={() => void step({ do: "answer", id, version, answer: "decline" })} className={LINE}>{t("decline")}</button>
          </div>
        )}
      </>
    ) : <p className={P}>{t("sent", { name: who(h.asker) })}</p>;
  } else if (h.isHelper && h.status === "CHECKING") {
    body = (
      <>
        <p className={`${P} font-semibold`}>{t("yourDraft")}</p>
        <Label text={t("yourDraftHint", { name: who(h.asker) })}><textarea rows={9} maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /></Label>
        {choose && (
          <div className="grid gap-3 rounded-xl border-2 border-[var(--c)] bg-white p-3.5">
            <p className={`${P} font-semibold`}>{t("choose")}</p>
            <p className={`${P} max-h-72 overflow-y-auto whitespace-pre-wrap break-words`}>{theirs}</p>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setText(theirs); setSeen(theirs); }} className={LINE}>{t("useTheirs")}</button><button type="button" onClick={() => setSeen(theirs)} className={LINE}>{t("keepMine")}</button></div>
          </div>
        )}
        <Said h={h} />
        {!h.isChecked && <p className={SMALL}>{h.checker ? t("beingChecked", { name: h.checker }) : t("notCheckedYet")}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || choose || !text.trim()} onClick={() => void step({ do: "send", id, version, text, seenCheck: h.isChecked })} className={SOLID}>{t(h.isChecked ? "send" : "sendUnchecked", { name: who(h.asker) })}</button>
          {giveBack({ step: "ready", seenCheck: h.isChecked })}
        </div>
      </>
    );
  } else if (h.brief) {
    const brief = h.brief;
    body = (
      <>
        <p className={`${P} font-semibold`}>{t("yours")}</p>
        <Brief h={h} when={when} />
        <p className={P}>{t("yoursHow")} <Link href="/my-goodtribes?tab=connections" className="font-semibold underline underline-offset-4">{t("connect")}</Link></p>
        {pasting && <Label text={t("paste")}><textarea autoFocus rows={7} maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /></Label>}
        <div className="flex flex-wrap gap-2">
          {pasting
            ? <button type="button" disabled={busy || !text.trim()} onClick={() => void step({ do: "draft", id, version, text })} className={SOLID}>{t("pasteDone")}</button>
            : <><button type="button" onClick={() => void reload()} className={SOLID}>{t("look")}</button><button type="button" onClick={() => { copy(briefAsText(brief, locale), "brief"); setPasting(true); }} className={LINE}>{t("byHand")}</button></>}
          {giveBack({ step: "draft" })}
        </div>
        <p role="status" className={`${SMALL} empty:hidden`}>{copied === "brief" ? t("briefCopied") : ""}</p>
      </>
    );
  } else if (h.isChecker && h.status === "CHECKING" && !h.isChecked && !h.mayCheck) {
    body = <><p className={`${P} font-semibold`}>{t("youCheck")}</p><p className={P}>{t("youCheckHow")}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void reload()} className={SOLID}>{t("lookCheck")}</button>{giveBack({ step: "check" })}</div></>;
  } else if (h.isChecker && h.status === "CHECKING" && h.isChecked) {
    body = <p className={P}>{t("checkDone", { name: who(h.helper) })}</p>;
  } else {
    body = (
      <>
        <p className={`${P} font-semibold`}>{h.mayDraft ? t(h.isAsker ? "waiting" : "canYou", { name: who(h.asker) }) : h.mayCheck ? t("canYouCheck", { name: who(h.helper) }) : t(h.status === "DRAFTING" ? "writing" : "reading", { name: who(h.helper) })}</p>
        <Brief h={h} when={when} />
        {h.late && h.isAsker && <p className={`${P} rounded-xl bg-[#FFF1D6] p-3`}>{t("late")}</p>}
        {(h.mayDraft || h.mayCheck) && (
          <div><button type="button" disabled={busy} onClick={() => void step({ do: "accept", id, kind: h.mayDraft ? "draft" : "check" })} className={h.isAsker ? LINE : SOLID}>{t(h.mayCheck && !h.mayDraft ? "acceptCheck" : h.isAsker ? "acceptOwn" : "accept")}</button></div>
        )}
      </>
    );
  }
  return (
    <div className="grid min-w-0 gap-3">
      {body}
      {h.mayTakeOver && h.status !== "SENT" && <div><button type="button" disabled={busy} onClick={() => void step({ do: "takeOver", id })} className="min-h-11 text-[15px] font-bold text-[var(--c)] underline underline-offset-4 disabled:opacity-50">{t("takeOver")}</button></div>}
    </div>
  );
}

function Brief({ h, when }: { h: AiHelpView; when: string }) {
  const t = useTranslations("CardAiHelp");
  return (
    <div className="grid gap-2 rounded-xl bg-white p-3.5">
      <p className={`${P} whitespace-pre-wrap break-words`}>{h.need}</p>
      {h.changeNote && <p className={`${P} whitespace-pre-wrap break-words`}><strong>{t("wasMissing")}</strong> {h.changeNote}</p>}
      <Material h={h} />
      <p className={SMALL}>{t("readsBy", { name: h.asker ?? t("someone"), when })}</p>
    </div>
  );
}

function Material({ h }: { h: AiHelpView }) {
  const t = useTranslations("CardAiHelp");
  if (!h.material && !h.links.length) return null;
  return (
    <details>
      <summary className={`min-h-11 cursor-pointer py-2.5 text-[15px] font-bold ${INK}`}>{t("materialShow")}</summary>
      <p className={`${P} whitespace-pre-wrap break-words`}>{h.material}</p>
      {h.links.map((l) => <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow" className="block break-all py-1 text-[15px] underline underline-offset-4">{l}</a>)}
    </details>
  );
}

// What the AIs said about the text, the same for the helper and the reader.
function Said({ h }: { h: AiHelpView }) {
  const t = useTranslations("CardAiHelp");
  return (
    <>
      {h.disagreement && <div className="rounded-xl bg-[#FFF1D6] p-3.5"><p className={`${P} font-bold`}>{t("disagree")}</p><p className={`${P} whitespace-pre-wrap break-words`}>{h.disagreement}</p></div>}
      {(h.status !== "CHECKING" || h.isChecked) && (
        <p className={`${SMALL} whitespace-pre-wrap break-words`}>
          {h.status !== "CHECKING" && <>{t("from", { name: h.helper ?? t("someone") })} </>}
          {h.isChecked ? <>{t("checkedBy", { name: h.checker ?? t("someone") })} {h.checked}</> : <strong>{t("notChecked")}</strong>}
          {h.edited && <> <strong>{t("edited")}</strong></>}
        </p>
      )}
      {h.changes && <p className={`${SMALL} whitespace-pre-wrap break-words`}><strong>{t("changes")}</strong> {h.changes}</p>}
      {h.uncertain && <p className={`${SMALL} whitespace-pre-wrap break-words`}><strong>{t("uncertain")}</strong> {h.uncertain}</p>}
    </>
  );
}

function Text({ children }: { children: ReactNode }) {
  return <div className={`whitespace-pre-wrap break-words rounded-xl bg-white p-3.5 text-[16px] leading-relaxed ${INK}`}>{children}</div>;
}
function Label({ text, hint, children }: { text: string; hint?: string; children: ReactNode }) {
  return <label className={`grid min-w-0 gap-1.5 text-[16px] font-semibold ${INK}`}><span>{text}{hint && <span className="block text-[15px] font-normal text-[#47524D]">{hint}</span>}</span>{children}</label>;
}
