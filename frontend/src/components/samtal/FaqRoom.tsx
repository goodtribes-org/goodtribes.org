"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { DISPLAY, LEAD, TITLE } from "@/components/resan/styles";
import { LIGHT, MAIN } from "@/components/uppgifter/TaskRoomBar";
import { askFaqQuestion, deleteFaq, moveFaq, saveFaq } from "@/app/[locale]/projects/[slug]/(public)/faq/actions";
import type { FaqItem, FaqWaiting } from "@/app/[locale]/projects/[slug]/(public)/faq/FaqView";

const FIELD = "mt-1 w-full rounded-2xl border border-[#8B9891] bg-white px-4 py-2.5 text-[17px] font-normal text-dark-slate";
const SMALL = "inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-dark-slate/85 hover:text-dark-slate hover:underline disabled:opacity-35";
const LABEL = "block text-[16px] font-semibold text-dark-slate";

type Edited = { id: string | null; question: string; answer: string };

// Frågor och svar in the project's own room (#1073): asking comes first, then
// what waits for an answer, then the answers. Who may do what is decided in
// the same actions as before.
export default function FaqRoom({ slug, items, waiting, mine, canEdit, loggedIn, loginHref }: { slug: string; items: FaqItem[]; waiting: FaqWaiting[]; mine: { id: string; question: string }[]; canEdit: boolean; loggedIn: boolean; loginHref: string }) {
  const t = useTranslations("ProjectConversation");
  const r = useTranslations("OnePlace.faq");
  const router = useRouter();
  const [form, setForm] = useState<"ask" | Edited | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // Open from the start, and left as the reader has it when the order changes.
  const [first] = useState(items[0]?.id);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const act = (work: () => Promise<object>) => start(async () => {
    const result = await work().catch(() => ({ error: true }));
    setFailed("error" in result);
    setRemoving(null);
    router.refresh();
  });
  const editing = (id: string | null) => !!form && form !== "ask" && form.id === id;
  const editor = form && form !== "ask" ? <Editor key={form.id ?? "new"} slug={slug} item={form} onDone={() => setForm(null)} /> : null;
  const remove = (id: string): ReactNode => removing === id ? (
    <span className="inline-flex flex-wrap items-center gap-x-4 text-[15px] text-dark-slate">{r("removeSure")}
      <button type="button" disabled={pending} onClick={() => act(() => deleteFaq(slug, id))} className={SMALL}>{r("removeYes")}</button>
      <button type="button" onClick={() => setRemoving(null)} className={SMALL}>{t("cancel")}</button>
    </span>
  ) : <button type="button" onClick={() => setRemoving(id)} className={SMALL}>{t("remove")}</button>;

  return (
    <div className="pt-3 sm:px-2 sm:pt-5">
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 className={TITLE}>{r("title")}</h1>
          <p className={LEAD}>{r(canEdit ? "introTeam" : "intro")}</p>
        </div>
        {canEdit ? <button type="button" onClick={() => setForm({ id: null, question: "", answer: "" })} className={LIGHT}>{r("add")}</button>
          : !loggedIn ? <Link href={loginHref} className={MAIN}>{t("askLogin")}</Link>
          : form !== "ask" && <button type="button" onClick={() => { setSent(false); setForm("ask"); }} className={MAIN}>{t("askButton")}</button>}
      </header>
      {form === "ask" && <Ask slug={slug} onCancel={() => setForm(null)} onSent={() => { setForm(null); setSent(true); router.refresh(); }} />}
      {editing(null) && editor}
      <div role="status">
        {sent && <p className="m-0 mt-4 text-[16px] font-semibold text-[var(--c)]">{t("askSent")}</p>}
        {failed && <p className="m-0 mt-4 text-[16px] font-semibold text-[#A12B1B]">{r("failed")}</p>}
      </div>

      {mine.length > 0 && (
        <section className="mt-7 border-l-[5px] border-[var(--c)] pl-5">
          <h2 className="m-0 text-[16px] font-bold text-dark-slate">{r("mine", { count: mine.length })}</h2>
          <ul className="m-0 mt-1 list-none p-0 text-[16px] text-dark-slate/85">{mine.map((m) => <li key={m.id} className="py-0.5">{m.question}</li>)}</ul>
        </section>
      )}

      {canEdit && waiting.length > 0 && (
        <section className="mt-8">
          <h2 className={`${DISPLAY} text-[26px] leading-tight`}>{t("faqWaiting", { count: waiting.length })}</h2>
          <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
            {waiting.map((w) => (
              <li key={w.id} className="py-4">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <p className="m-0 min-w-0 flex-[1_1_260px] break-words text-[17px] font-semibold text-dark-slate">{w.question}<span className="block text-[14.5px] font-normal text-dark-slate/80">{[w.askedBy, w.when].filter(Boolean).join(" · ")}</span></p>
                  {!editing(w.id) && <button type="button" aria-label={r("answerAria", { question: w.question })} onClick={() => setForm({ id: w.id, question: w.question, answer: "" })} className={MAIN}>{t("answer")}</button>}
                  {remove(w.id)}
                </div>
                {editing(w.id) && editor}
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 ? <p className="mt-8 text-[17px] text-dark-slate/85">{canEdit ? r("emptyTeam") : t("faqEmpty")}</p> : (
        <ul className="m-0 mt-8 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {items.map((f, i) => (
            <li key={f.id}>
              <details open={f.id === first} className="group/svar">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 py-4 hover:text-[var(--c)] [&::-webkit-details-marker]:hidden">
                  <h2 className={`${DISPLAY} min-w-0 flex-1 break-words text-[20px] leading-snug !text-inherit`}>{f.question}</h2>
                  <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-[var(--c)] group-open/svar:rotate-180" />
                </summary>
                {editing(f.id) ? <div className="pb-5">{editor}</div> : (
                  <div className="pb-5">
                    <p className="m-0 max-w-[68ch] whitespace-pre-line break-words text-[17px] leading-relaxed text-dark-slate">{f.answer}</p>
                    {canEdit && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-5">
                        <button type="button" onClick={() => setForm(f)} className={SMALL}>{t("edit")}</button>
                        <button type="button" disabled={pending || i === 0} onClick={() => act(() => moveFaq(slug, f.id, -1))} className={SMALL}><ArrowUp aria-hidden className="h-4 w-4" />{r("up")}</button>
                        <button type="button" disabled={pending || i === items.length - 1} onClick={() => act(() => moveFaq(slug, f.id, 1))} className={SMALL}><ArrowDown aria-hidden className="h-4 w-4" />{r("down")}</button>
                        {remove(f.id)}
                      </div>
                    )}
                  </div>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const KNOWN = ["empty", "tooLong", "login", "notFound", "forbidden"];
function useFormError() {
  const t = useTranslations("ProjectConversation");
  const r = useTranslations("OnePlace.faq");
  const [error, setError] = useState<string | null>(null);
  // A guard's own words (too many at once) are already written for people.
  return { shown: error, fail: (e?: string) => setError(e === undefined ? r("failed") : KNOWN.includes(e) ? t(`error.${e}` as "error.empty") : e) };
}

function Ask({ slug, onSent, onCancel }: { slug: string; onSent: () => void; onCancel: () => void }) {
  const t = useTranslations("ProjectConversation");
  const r = useTranslations("OnePlace.faq");
  const [text, setText] = useState("");
  const { shown, fail } = useFormError();
  const [pending, start] = useTransition();
  return (
    <form className="mt-5 border-y border-dark-slate/15 py-5" onSubmit={(e) => {
      e.preventDefault();
      if (text.trim()) start(async () => { try { const x = await askFaqQuestion(slug, text); if ("error" in x) fail(x.error); else onSent(); } catch { fail(); } });
    }}>
      <label className={LABEL}>{r("yourQuestion")}<textarea autoFocus rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} className={FIELD} /></label>
      <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{r("askNote")}</p>
      {shown && <p role="alert" className="m-0 mt-2 text-[15px] font-semibold text-[#A12B1B]">{shown}</p>}
      <div className="mt-3 flex flex-wrap gap-3"><button type="submit" disabled={pending || !text.trim()} className={`${MAIN} disabled:opacity-50`}>{t("askSend")}</button><button type="button" onClick={onCancel} className={LIGHT}>{t("cancel")}</button></div>
    </form>
  );
}

function Editor({ slug, item, onDone }: { slug: string; item: Edited; onDone: () => void }) {
  const t = useTranslations("ProjectConversation");
  const router = useRouter();
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer);
  const { shown, fail } = useFormError();
  const [pending, start] = useTransition();
  return (
    <form className="mt-4 space-y-3" onSubmit={(e) => {
      e.preventDefault();
      if (question.trim() && answer.trim()) start(async () => { try { const x = await saveFaq(slug, { id: item.id, question, answer }); if ("error" in x) return fail(x.error); onDone(); router.refresh(); } catch { fail(); } });
    }}>
      <label className={LABEL}>{t("faqQuestionPlaceholder")}<input autoFocus={!item.question} maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} className={FIELD} /></label>
      <label className={LABEL}>{t("faqAnswerPlaceholder")}<textarea autoFocus={!!item.question} rows={4} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} className={FIELD} /></label>
      {shown && <p role="alert" className="m-0 text-[15px] font-semibold text-[#A12B1B]">{shown}</p>}
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={pending || !question.trim() || !answer.trim()} className={`${MAIN} disabled:opacity-50`}>{t("save")}</button><button type="button" onClick={onDone} className={LIGHT}>{t("cancel")}</button></div>
    </form>
  );
}
