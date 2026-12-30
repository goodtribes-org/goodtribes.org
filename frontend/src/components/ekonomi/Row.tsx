"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, FileText, Lock, MessageCircleQuestion, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { answerRow, approveRow, askRow, correctRow, removeRow, saveLedTo } from "@/app/money-actions";
import FlagContentButton from "@/components/FlagContentButton";
import { Link, usePathname } from "@/i18n/navigation";
import type { MoneyPageData, MoneyRow } from "@/lib/moneyRules";
import { FIELD, GREEN, LINK, OUTLINE, QUIET, WRONG, kr, signed } from "./look";

type Form = "ask" | "fix" | "led" | `answer:${string}`;

const dayIn = (lang: string) => (d: string, tz = "UTC") => new Date(d).toLocaleDateString(lang === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: tz });

export default function Row({ row: r, data, lang, open, toggle, see }: { row: MoneyRow; data: MoneyPageData; lang: string; open: boolean; toggle: () => void; see: (id: string) => void }) {
  const t = useTranslations("Money");
  const day = dayIn(lang);
  const unanswered = r.questions.some((q) => !q.answer);
  const Icon = r.fixesId ? Undo2 : r.amount > 0 ? ArrowDownLeft : ArrowUpRight;
  return (
    <li id={r.id} className="scroll-mt-28">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full items-center gap-3 rounded-xl py-4 text-left hover:bg-[#F5F8F6] sm:gap-4 sm:px-2">
        <span aria-hidden className={`hidden h-10 w-10 shrink-0 place-items-center rounded-full min-[380px]:grid ${r.amount > 0 ? "bg-[#DDF0CF]" : "bg-[#EEF1EF]"}`}><Icon size={19} /></span>
        <span className="min-w-0 flex-1"><b className="block text-[16px] leading-snug [overflow-wrap:anywhere]">{r.fixesId ? t("fixOf", { title: r.title }) : r.title}</b><span className={`block text-[15px] ${QUIET}`}>{day(r.day)}{r.questions.length > 0 && <span className={unanswered ? "font-bold text-[#A33B00]" : ""}> · {unanswered ? t("questionWaits") : t("questionsAnswered", { count: r.questions.length })}</span>}{r.fixedById && <span> · {t("isFixed")}</span>}</span></span>
        <b className="shrink-0 whitespace-nowrap text-[16px] tabular-nums">{signed(r.amount)}</b>
        <ChevronDown aria-hidden size={20} className={`hidden shrink-0 transition-transform sm:block ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="pb-6 sm:pl-[64px]"><RowBody row={r} data={data} lang={lang} see={see} /></div>}
    </li>
  );
}

/** What stands behind a row: why, who approved it, the questions, and what one may do. */
export function RowBody({ row: r, data, lang, see }: { row: MoneyRow; data: MoneyPageData; lang: string; see: (id: string) => void }) {
  const t = useTranslations("Money");
  const path = usePathname();
  const [form, setForm] = useState<Form | null>(null);
  const [text, setText] = useState("");
  const [clean, setClean] = useState(false);
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState<{ text: string; wrong: boolean } | null>(null);
  const [busy, start] = useTransition();
  const said = useRef<HTMLParagraphElement>(null);
  const day = dayIn(lang);
  const show = (f: Form, value = "") => { setForm(f); setText(value); setClean(false); setNote(null); };
  const run = (act: () => Promise<boolean | { ok: true } | { error: string }>, done?: string) =>
    start(async () => {
      const res = await act().catch(() => false);
      const error = typeof res === "object" && "error" in res ? res.error : res === false ? "failed" : null;
      setNote(error ? { text: t.has(`error.${error}`) ? t(`error.${error}`) : t("error.failed"), wrong: true } : done ? { text: done, wrong: false } : null);
      if (!error) { setForm(null); setText(""); }
      setTimeout(() => said.current?.focus(), 30);
    });
  const send = () => {
    if (!text.trim() && form !== "led") return;
    if (form === "ask") run(() => askRow(r.id, text), t("askedDone"));
    else if (form === "fix") run(() => correctRow(r.id, text, clean), t("fixSent"));
    else if (form === "led") run(() => saveLedTo(r.id, text));
    else if (form) run(() => answerRow(form.slice(7), text));
  };
  const editor = (label: string, hint: string | null, button: string, extra?: React.ReactNode) => (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="mt-4">
      <label className="block text-[16px] font-bold">{label}<textarea autoFocus rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} field-sizing-content`} /></label>
      {hint && <p className={`m-0 mt-1 text-[15px] ${QUIET}`}>{hint}</p>}
      {extra}
      <div className="mt-3 flex flex-wrap items-center gap-x-5"><button type="submit" disabled={busy || (!text.trim() && form !== "led")} className={GREEN}>{button}</button><button type="button" onClick={() => setForm(null)} className={LINK}>{t("cancel")}</button></div>
    </form>
  );

  return (
    <div className="text-[16px]">
        {r.why && <p className="m-0 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{r.why}</p>}
        {r.ledTo && <p className="m-0 mt-3 whitespace-pre-line rounded-2xl bg-[#EAF5EF] px-4 py-3 [overflow-wrap:anywhere]"><b>{t("ledTo")}</b> {r.ledTo}</p>}
        <p className={`m-0 mt-3 text-[15px] ${QUIET}`}>{r.campaign ? t("fromCampaign") : r.waiting ? t("approvedSoFar", { count: r.approvals }) : r.kind === "IN" && !r.fixesId ? t("inNeedsNone") : r.approvedBy ? t("approvedBy", { names: new Intl.ListFormat(lang).format(r.approvedBy) }) : t(data.projectId ? "approvedTeam" : "approvedBoard")}</p>
        {r.toPeople && data.projectId && (r.payees ? (
          <div className="mt-4 rounded-2xl border-2 border-[#1F5F9E] p-4 sm:p-5">
            <p className="m-0 flex items-center gap-2 text-[15px] font-bold text-[#1F5F9E]"><Lock aria-hidden size={17} />{t("onlyTeam")}</p>
            <ul className="m-0 mt-2 list-none divide-y divide-[#E3EAE6] p-0">{r.payees.map((p, i) => <li key={i} className="flex items-center justify-between gap-4 py-2.5"><b>{p.name}</b><b className="whitespace-nowrap tabular-nums">{kr(p.amount)}</b></li>)}</ul>
            <p className={`m-0 mt-2 text-[15px] ${QUIET}`}>{t("onlyTeamHint")}</p>
          </div>
        ) : <p className="m-0 mt-3 flex gap-2.5 rounded-2xl bg-[#F3F6F4] px-4 py-3 text-[15px]"><Lock aria-hidden size={18} className="mt-0.5 shrink-0" />{t(data.team ? "noPayees" : "namesHidden")}</p>)}
        <div className="flex flex-wrap gap-x-5">
          {r.paperUrl && <a href={r.paperUrl} target="_blank" rel="noopener noreferrer nofollow" className={LINK}><FileText aria-hidden size={16} />{t("paper")}</a>}
          {(r.fixesId ?? r.fixedById) && <button type="button" onClick={() => see((r.fixesId ?? r.fixedById)!)} className={LINK}>{r.fixesId ? t("seeWrong") : t("seeFix")}</button>}
          {data.mayWrite && !r.campaign && !r.waiting && <button type="button" onClick={() => show("led", r.ledTo ?? "")} className={LINK}>{r.ledTo ? t("ledChange") : t("ledWrite")}</button>}
          {data.mayWrite && !r.campaign && !r.waiting && !r.fixesId && !r.fixedById && <button type="button" onClick={() => show("fix")} className={LINK}>{t("fix")}</button>}
        </div>

        {r.waiting && (
          <div className="mt-3">
            {r.mayApprove ? <><p className="m-0 leading-relaxed">{t("approveAsk")}</p><button type="button" disabled={busy} onClick={() => run(() => approveRow(r.id))} className={`${GREEN} mt-3`}>{t("approve")}</button></> : <p className="m-0">{t("approveOthers")}</p>}
            {r.mayRemove && (sure
              ? <p className="m-0 mt-2 flex flex-wrap items-center gap-x-4">{t("removeSure")}<button type="button" disabled={busy} onClick={() => run(() => removeRow(r.id))} className={`${LINK} !text-[#A33B00]`}>{t("removeYes")}</button><button type="button" onClick={() => setSure(false)} className={LINK}>{t("cancel")}</button></p>
              : <button type="button" onClick={() => setSure(true)} className={`${LINK} sm:ml-5`}>{t("remove")}</button>)}
          </div>
        )}

        {r.questions.length > 0 && (
          <ul className="m-0 mt-3 list-none space-y-3 p-0">{r.questions.map((q) => (
            <li key={q.id} className="rounded-2xl bg-[#F3F6F4] px-4 py-3">
              <p className="m-0 whitespace-pre-line [overflow-wrap:anywhere]"><b>{q.who}</b> <span className={`text-[15px] ${QUIET}`}>{day(q.at, "Europe/Stockholm")}</span><br />{q.text}</p>
              {q.answer ? <p className="m-0 mt-3 whitespace-pre-line border-l-[3px] border-[#2A8F4B] pl-3 [overflow-wrap:anywhere]"><b>{q.answer.who}</b><br />{q.answer.text}</p> : <p className="m-0 mt-2 text-[15px] font-bold text-[#A33B00]">{t("waitsForAnswer")}</p>}
              {data.mayWrite && !q.answer && (form === `answer:${q.id}` ? editor(t("yourAnswer"), t("everyoneSees"), t("answer")) : <button type="button" onClick={() => show(`answer:${q.id}`)} className={LINK}>{t("answer")}</button>)}
              {data.me && !q.mine && <FlagContentButton targetType="MoneyQuestion" targetId={q.id} />}
            </li>
          ))}</ul>
        )}

        {form === "led" && editor(t("ledLabel"), t("ledHint"), t("save"))}
        {form === "fix" && editor(t("fixLabel"), t("fixHint"), t("fixSend"), <Mine checked={clean} set={setClean} label={t("gainsNothing")} />)}
        {form === "ask" && editor(t("askLabel"), t("everyoneSees"), t("askSend"))}
        {!r.waiting && !r.campaign && form !== "ask" && <div className="mt-4">{data.me ? <button type="button" onClick={() => show("ask")} className={OUTLINE}><MessageCircleQuestion aria-hidden size={18} />{t("ask")}</button> : <Link href={`/login?callbackUrl=${encodeURIComponent(`/${lang}${path}#${r.id}`)}`} className={OUTLINE}><MessageCircleQuestion aria-hidden size={18} />{t("askLogin")}</Link>}</div>}
        <p ref={said} role="status" tabIndex={-1} className={note ? `${note.wrong ? WRONG : "m-0 font-semibold text-[#115C43]"} mt-3 outline-none` : "sr-only"}>{note?.text}</p>
    </div>
  );
}

export function Mine({ checked, set, label }: { checked: boolean; set: (v: boolean) => void; label: string }) {
  return <label className="mt-3 flex min-h-11 items-start gap-3 text-[16px]"><input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#115C43]" />{label}</label>;
}
