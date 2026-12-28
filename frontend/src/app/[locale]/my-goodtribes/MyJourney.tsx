"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Check, Eye, Lock, Pencil, RefreshCw } from "lucide-react";
import JourneyBadge from "@/components/JourneyBadge";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES } from "@/components/ny-startsida/values";
import { Link, useRouter } from "@/i18n/navigation";
import { type Entry, MAX_WORDS, QUESTIONS, WISHES, type Wish } from "@/lib/myJourneyRules";
import { chooseJourneyWish, saveJourneyWords, showJourneyPart } from "./journey-actions";

const display = newHomeDisplayFont.className;
const quiet = "text-[#4B5F57]";
const card = "rounded-[28px] bg-white p-6 shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-8";
const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#115C43] px-7 text-base font-semibold text-white hover:bg-[#0c4733] disabled:opacity-50";
const link = "inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-[#115C43] underline underline-offset-4";
const FIRST = 8;

type Said = "shown" | "private" | "crisis" | "error" | null;

export default function MyJourney({ entries, wish, pageOpen, memberHref }: { entries: Entry[]; wish: Wish | null; pageOpen: boolean; memberHref: string }) {
  const t = useTranslations("MyJourney");
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const [all, setAll] = useState(false);
  const [busy, start] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (said) status.current?.focus(); }, [said]);

  const answered = new Set(entries.flatMap((e) => ("question" in e ? [e.question] : [])));
  const left = QUESTIONS.filter((q) => !answered.has(q.id));
  const q = left[at % Math.max(1, left.length)];
  const shown = entries.filter((e) => e.shown).length;

  const save = () => {
    if (!q || !text.trim()) return;
    setSaid(null);
    start(async () => {
      const r = await saveJourneyWords(`q:${q.id}`, text, open).catch(() => "error" as const);
      setSaid(r === "saved" ? (open ? "shown" : "private") : r);
      if (r === "error") return;
      setText("");
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <div data-project-inner className="mx-auto w-full max-w-[1080px] px-4 pb-16 text-[#1B2F2A]">
      <Link href="/my-goodtribes" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#0c4733]"><ArrowLeft size={18} aria-hidden />{t("back")}</Link>
      <div className="mt-2 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className={card}>
            <h1 className={`${display} m-0 text-[34px] font-bold leading-tight sm:text-[42px]`}>{t("title")}</h1>
            <p className={`m-0 mt-1 flex items-start gap-2 text-base ${quiet}`}><Lock size={16} className="mt-1 shrink-0" aria-hidden />{t("onlyYou")}</p>
            <p ref={status} tabIndex={-1} role="status" className={said ? `m-0 mt-5 whitespace-pre-line text-base font-semibold outline-none ${said === "error" ? "text-[#8A2A0B]" : said === "crisis" ? "rounded-2xl bg-[#FFF1E2] p-5 !font-normal leading-7" : "text-[#115C43]"}` : "sr-only"}>
              {said && <>{(said === "shown" || said === "private") && <Check size={16} className="mr-1 inline" aria-hidden />}{t(`said.${said === "shown" && !pageOpen ? "shownLater" : said}`)}</>}
            </p>
            {q ? (
              <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ background: VALUES[q.v].tint }} className="mt-5 rounded-[24px] p-5 sm:p-7">
                <p className="m-0 flex items-center gap-2.5 text-sm font-bold"><JourneyBadge v={q.v} size={32} /> {t(`values.${q.v}`)}</p>
                <label htmlFor="svar" className={`${display} mt-4 block text-balance text-[24px] font-bold leading-[1.2] sm:text-[30px]`}>{t(`questions.${q.id}.ask`)}</label>
                <p id="svar-tips" className="mb-4 mt-2 text-base">{t(`questions.${q.id}.hint`)}</p>
                <textarea id="svar" aria-describedby="svar-tips" rows={3} maxLength={MAX_WORDS} value={text} onChange={(e) => setText(e.target.value)} className="field-sizing-content min-h-28 w-full rounded-2xl border border-[#5F766C] bg-white p-4 text-lg leading-7" />
                <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-base"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="size-5 shrink-0 accent-[#115C43]" /> {t("showAnswer")}</label>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                  <button type="submit" disabled={busy || !text.trim()} className={primary}>{busy ? t("saving") : t("save")}</button>
                  {left.length > 1 && <button type="button" onClick={() => { setAt((at + 1) % left.length); setSaid(null); }} className={`${link} !text-[#1B2F2A]`}><RefreshCw size={15} aria-hidden /> {t("another")}</button>}
                </div>
              </form>
            ) : <p className="m-0 mt-5 text-lg font-bold">{t("allAnswered")}</p>}
          </section>

          <section className={card} aria-labelledby="har-gatt">
            <h2 id="har-gatt" className={`${display} m-0 text-[26px] font-bold`}>{t("soFar")}</h2>
            {entries.length === 0 && <p className={`m-0 mt-2 text-lg leading-8 ${quiet}`}>{t("nothingYet")} <Link href="/micro-tasks" className="font-semibold text-[#115C43] underline underline-offset-4">{t("findTask")}</Link></p>}
            <ol className="m-0 mt-5 list-none p-0">
              {(all ? entries : entries.slice(0, FIRST)).map((e, i, list) => <Row key={e.key} entry={e} last={i === list.length - 1} />)}
            </ol>
            {!all && entries.length > FIRST && <button type="button" onClick={() => setAll(true)} className={`${link} mt-4`}>{t("showAll", { count: entries.length })}</button>}
          </section>
        </div>

        <aside className="space-y-5">
          <Wishes wish={wish} done={entries.filter((e) => "kind" in e && e.kind === "card").length} />
          <section className={`${card} !p-6`}>
            <h2 className="m-0 text-lg font-bold">{t("othersSee")}</h2>
            <p className={`m-0 mt-1 text-base ${quiet}`}>{pageOpen ? t("othersCount", { shown }) : t("pageClosed")}</p>
            {pageOpen ? <Link href={memberHref} className={link}>{t("seePage")} <ArrowRight size={15} aria-hidden /></Link> : <Link href="/profile" className={link}>{t("openPage")} <ArrowRight size={15} aria-hidden /></Link>}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ entry: e, last }: { entry: Entry; last: boolean }) {
  const t = useTranslations("MyJourney");
  const locale = useLocale();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(e.words ?? "");
  const [note, setNote] = useState<"error" | "crisis" | null>(null);
  const [busy, start] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (editing) field.current?.focus(); }, [editing]);
  const what = "question" in e ? t(`questions.${e.question}.ask`) : t(`event.${e.kind}`, { title: e.title });
  const close = () => { setEditing(false); setTimeout(() => edit.current?.focus(), 0); };
  return (
    <li className={`relative flex gap-4 ${last ? "" : "pb-7"}`}>
      {!last && <span aria-hidden className="absolute bottom-0 left-[19px] top-10 w-0.5 bg-[#D5E0DA]" />}
      <JourneyBadge v={e.v} />
      <div className="min-w-0 flex-1">
        <p className={`m-0 text-sm font-semibold ${quiet}`}>{new Date(e.at).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" })}</p>
        <h3 className="m-0 text-[17px] font-bold leading-snug [overflow-wrap:anywhere]">{what}</h3>
        {"kind" in e && e.kind === "card" && <p className={`m-0 text-[15px] ${quiet}`}><Link href={`/projects/${e.project.slug}`} className="underline underline-offset-4">{e.project.title}</Link></p>}
        {editing ? (
          <form
            className="mt-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              start(async () => {
                const r = await saveJourneyWords(e.key, text).catch(() => "error" as const);
                setNote(r === "saved" ? null : r);
                if (r === "error") return;
                close();
                router.refresh();
              });
            }}
          >
            <textarea ref={field} aria-label={t("yourWordsAbout", { what })} rows={2} maxLength={MAX_WORDS} value={text} onChange={(ev) => setText(ev.target.value)} className="field-sizing-content min-h-20 w-full rounded-2xl border border-[#5F766C] bg-white p-3 text-[17px] leading-7" />
            <div className="mt-1 flex flex-wrap items-center gap-x-5">
              <button type="submit" disabled={busy} className={`${primary} !min-h-11 !px-5`}>{busy ? t("saving") : t("save")}</button>
              <button type="button" onClick={() => { setText(e.words ?? ""); close(); }} className={link}>{t("cancel")}</button>
              {"question" in e && <span className={`text-sm ${quiet}`}>{t("emptyRemoves")}</span>}
            </div>
          </form>
        ) : e.words && <p className="m-0 mt-1.5 whitespace-pre-line text-[17px] leading-relaxed [overflow-wrap:anywhere]">”{e.words}”</p>}
        {note && <p role="alert" className={`m-0 mt-2 whitespace-pre-line text-base ${note === "error" ? "font-semibold text-[#8A2A0B]" : "rounded-2xl bg-[#FFF1E2] p-4 leading-7"}`}>{t(`said.${note}`)}</p>}
        {!editing && (
          <div className="flex flex-wrap items-center gap-x-6">
            {e.locked ? <span className={`inline-flex min-h-11 items-center gap-1.5 text-[15px] ${quiet}`}><Lock size={15} aria-hidden /> {t("lockedProject")}</span> : (
              <button type="button" disabled={busy} aria-pressed={e.shown} aria-label={t("showThis", { what })} onClick={() => start(async () => { const ok = await showJourneyPart(e.key, !e.shown).catch(() => false); setNote(ok ? null : "error"); router.refresh(); })} className={`inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold ${e.shown ? "text-[#115C43]" : quiet}`}>
                {e.shown ? <><Eye size={16} aria-hidden /> {t("kind" in e ? "isLifted" : "isShown")}</> : <><Lock size={15} aria-hidden /> {t("kind" in e ? "notLifted" : "isPrivate")}</>}
              </button>
            )}
            <button ref={edit} type="button" onClick={() => { setText(e.words ?? ""); setEditing(true); }} className={link}><Pencil size={14} aria-hidden /> {e.words ? t("change") : t("addWords")}</button>
          </div>
        )}
      </div>
    </li>
  );
}

// Leva gott: honest about what there is today. There's no way to earn money
// through GoodTribes yet, so nothing here may look like an amount or an offer.
function Wishes({ wish, done }: { wish: Wish | null; done: number }) {
  const t = useTranslations("MyJourney");
  const [picked, setPicked] = useState(wish);
  const [failed, setFailed] = useState(false);
  return (
    <section className={`${card} !p-6`}>
      <h2 className="m-0 flex items-center gap-3 text-lg font-bold"><JourneyBadge v="live" /> {t("values.live")}</h2>
      <fieldset className="m-0 mt-4 border-0 p-0">
        <legend className="p-0 text-base font-bold">{t("wish.ask")}</legend>
        {WISHES.map((w) => (
          <label key={w} className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
            <input type="radio" name="vill" checked={picked === w} onChange={async () => { const before = picked; setPicked(w); const ok = await chooseJourneyWish(w).catch(() => false); setFailed(!ok); if (!ok) setPicked(before); }} className="size-5 shrink-0 accent-[#115C43]" />
            {t(`wish.${w}`)}
          </label>
        ))}
      </fieldset>
      {failed && <p role="alert" className="m-0 mt-1 text-base font-semibold text-[#8A2A0B]">{t("said.error")}</p>}
      <div aria-live="polite">
        {picked && (
          <div className="mt-3 border-t border-[#E3EAE6] pt-4 text-base leading-7">
            {picked !== "LEARN" && <p className="m-0 mb-4">{t("wish.notYet")}</p>}
            <p className="m-0 font-bold">{t("wish.doneTitle")}</p>
            <p className={`m-0 mt-1 ${quiet}`}>{t("wish.done", { count: done })}</p>
            {done > 0 ? <Link href="/my-goodtribes?tab=my-way#dela" className={link}>{t("wish.share")} <ArrowRight size={15} aria-hidden /></Link> : <Link href="/micro-tasks" className={link}>{t("findTask")} <ArrowRight size={15} aria-hidden /></Link>}
          </div>
        )}
      </div>
    </section>
  );
}
