"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { deleteFaq, moveFaq, saveFaq } from "./actions";

// FAQ (#386): the team's answers, one open at a time. Leads
// write, edit, order and remove them; everyone asks in the conversation above.

export type FaqItem = { id: string; question: string; answer: string };
export type FaqWaiting = { id: string; question: string; askedBy: string | null; when: string };

const ACCENT = "#E8531F";
const SUBTLE = "#4A514D";
const LINE = "#E4E4DF";
const input = "w-full rounded-xl border bg-white px-3 py-2 text-[15px] text-dark-slate outline-none focus:border-[#CFCBC2]";

function Editor({ slug, item, onDone }: { slug: string; item: { id: string | null; question: string; answer: string }; onDone: () => void }) {
  const t = useTranslations("ProjectConversation");
  const router = useRouter();
  const [q, setQ] = useState(item.question);
  const [a, setA] = useState(item.answer);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2 rounded-2xl border bg-[#FBFAF7] p-4" style={{ borderColor: LINE }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder={t("faqQuestionPlaceholder")} aria-label={t("faqQuestionPlaceholder")} className={input} style={{ borderColor: LINE }} />
      <textarea value={a} onChange={(e) => setA(e.target.value)} maxLength={4000} rows={4} placeholder={t("faqAnswerPlaceholder")} aria-label={t("faqAnswerPlaceholder")} className={input} style={{ borderColor: LINE }} />
      {error && <p className="m-0 text-[15px] text-[#A32A14]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-xl px-3 py-1.5 text-[15px] font-semibold" style={{ color: SUBTLE }}>{t("cancel")}</button>
        <button
          type="button"
          disabled={pending || !q.trim() || !a.trim()}
          onClick={() =>
            start(async () => {
              const r = await saveFaq(slug, { id: item.id, question: q, answer: a });
              if ("error" in r) return setError(t(`error.${r.error}` as "error.empty"));
              onDone();
              router.refresh();
            })
          }
          className="rounded-xl px-4 py-1.5 text-[15px] font-bold text-white disabled:opacity-50"
          style={{ background: ACCENT }}
        >
          {t("save")}
        </button>
      </div>
    </div>
  );
}

export default function FaqView({ slug, items, waiting, canEdit }: { slug: string; items: FaqItem[]; waiting: FaqWaiting[]; canEdit: boolean }) {
  const t = useTranslations("ProjectConversation");
  const tMove = useTranslations("ProjectPublic");
  const router = useRouter();
  const [open, setOpen] = useState(-1);
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });

  return (
    <div>
      {/* Leads: questions waiting for an answer */}
      {canEdit && waiting.length > 0 && (
        <section className="mb-6 rounded-2xl border-2 border-coral/30 bg-coral/5 p-4">
          <p className="m-0 font-semibold text-dark-slate">{t("faqWaiting", { count: waiting.length })}</p>
          <ul className="m-0 mt-3 list-none space-y-2 p-0">
            {waiting.map((w) =>
              editing === w.id ? (
                <li key={w.id}><Editor slug={slug} item={{ id: w.id, question: w.question, answer: "" }} onDone={() => setEditing(null)} /></li>
              ) : (
                <li key={w.id} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2.5">
                  <span className="min-w-0 text-[15px] text-dark-slate">
                    {w.question}
                    <span className="block text-[15px]" style={{ color: SUBTLE }}>{[w.askedBy, w.when].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex shrink-0 gap-3 text-[15px] font-semibold">
                    <button type="button" onClick={() => setEditing(w.id)} className="underline underline-offset-4">{t("answer")}</button>
                    <button type="button" disabled={pending} onClick={() => act(() => deleteFaq(slug, w.id))} style={{ color: SUBTLE }}>{t("remove")}</button>
                  </span>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      {items.length > 0 && (
        <ul className="m-0 list-none divide-y rounded-2xl border bg-white p-0" style={{ borderColor: LINE }}>
          {items.map((f, i) =>
            editing === f.id ? (
              <li key={f.id} className="p-3" style={{ borderColor: LINE }}><Editor slug={slug} item={f} onDone={() => setEditing(null)} /></li>
            ) : (
              <li key={f.id} style={{ borderColor: LINE }}>
                <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 min-h-12 px-5 py-4 text-left text-[17px] font-semibold text-dark-slate">
                  {f.question}
                  <span className="shrink-0 text-lg" style={{ color: ACCENT }} aria-hidden>{open === i ? "−" : "+"}</span>
                </button>
                {open === i && (
                  <div className="px-5 pb-4">
                    <p className="m-0 whitespace-pre-line text-[17px] leading-relaxed text-dark-slate">{f.answer}</p>
                    {canEdit && (
                      <p className="m-0 mt-2 flex gap-1 text-[15px] font-semibold [&>button]:min-h-11 [&>button]:min-w-11 [&>button]:px-2" style={{ color: SUBTLE }}>
                        <button type="button" onClick={() => setEditing(f.id)}>{t("edit")}</button>
                        <button type="button" disabled={pending || i === 0} onClick={() => act(() => moveFaq(slug, f.id, -1))} aria-label={tMove("moveUp")} className="disabled:opacity-30">↑</button>
                        <button type="button" disabled={pending || i === items.length - 1} onClick={() => act(() => moveFaq(slug, f.id, 1))} aria-label={tMove("moveDown")} className="disabled:opacity-30">↓</button>
                        <button type="button" disabled={pending} onClick={() => act(() => deleteFaq(slug, f.id))}>{t("remove")}</button>
                      </p>
                    )}
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      {canEdit && (
        <div className="mt-3">
          {editing === "new" ? (
            <Editor slug={slug} item={{ id: null, question: "", answer: "" }} onDone={() => setEditing(null)} />
          ) : (
            <button type="button" onClick={() => setEditing("new")} className="text-[15px] font-semibold underline underline-offset-4 min-h-11">+ {t("faqAdd")}</button>
          )}
        </div>
      )}
    </div>
  );
}
