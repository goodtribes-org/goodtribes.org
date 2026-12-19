"use client";

import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { askFaqQuestion, deleteFaq, moveFaq, saveFaq } from "./actions";

// FAQ (#386): the team's answers, one open at a time. Anyone logged in can
// ask; leads answer waiting questions and write, edit, order and remove.

export type FaqItem = { id: string; question: string; answer: string };
export type FaqWaiting = { id: string; question: string; askedBy: string | null; when: string };

const ACCENT = "#E8531F";
const SUBTLE = "#6B726E";
const MUTED = "#4A514D";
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
      <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder={t("faqQuestionPlaceholder")} className={input} style={{ borderColor: LINE }} />
      <textarea value={a} onChange={(e) => setA(e.target.value)} maxLength={4000} rows={4} placeholder={t("faqAnswerPlaceholder")} className={input} style={{ borderColor: LINE }} />
      {error && <p className="m-0 text-xs text-[#C8553D]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-xl px-3 py-1.5 text-sm font-semibold" style={{ color: SUBTLE }}>{t("cancel")}</button>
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
          className="rounded-xl px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
          style={{ background: ACCENT }}
        >
          {t("save")}
        </button>
      </div>
    </div>
  );
}

export default function FaqView({ slug, items, waiting, canEdit, loggedIn, loginHref }: { slug: string; items: FaqItem[]; waiting: FaqWaiting[]; canEdit: boolean; loggedIn: boolean; loginHref: string }) {
  const t = useTranslations("ProjectConversation");
  const router = useRouter();
  const [open, setOpen] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
                  <span className="min-w-0 text-sm text-dark-slate">
                    {w.question}
                    <span className="block text-xs" style={{ color: SUBTLE }}>{[w.askedBy, w.when].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex shrink-0 gap-3 text-sm font-semibold">
                    <button type="button" onClick={() => setEditing(w.id)} className="text-coral">{t("answer")}</button>
                    <button type="button" disabled={pending} onClick={() => act(() => deleteFaq(slug, w.id))} style={{ color: SUBTLE }}>{t("remove")}</button>
                  </span>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      {items.length === 0 ? (
        <p className="text-sm" style={{ color: SUBTLE }}>{t("faqEmpty")}</p>
      ) : (
        <ul className="m-0 list-none divide-y rounded-2xl border bg-white p-0" style={{ borderColor: LINE }}>
          {items.map((f, i) =>
            editing === f.id ? (
              <li key={f.id} className="p-3" style={{ borderColor: LINE }}><Editor slug={slug} item={f} onDone={() => setEditing(null)} /></li>
            ) : (
              <li key={f.id} style={{ borderColor: LINE }}>
                <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-dark-slate">
                  {f.question}
                  <span className="shrink-0 text-lg" style={{ color: ACCENT }} aria-hidden>{open === i ? "−" : "+"}</span>
                </button>
                {open === i && (
                  <div className="px-5 pb-4">
                    <p className="m-0 whitespace-pre-line leading-relaxed" style={{ color: MUTED }}>{f.answer}</p>
                    {canEdit && (
                      <p className="m-0 mt-3 flex gap-3 text-xs font-semibold" style={{ color: SUBTLE }}>
                        <button type="button" onClick={() => setEditing(f.id)}>{t("edit")}</button>
                        <button type="button" disabled={pending || i === 0} onClick={() => act(() => moveFaq(slug, f.id, -1))} className="disabled:opacity-30">↑</button>
                        <button type="button" disabled={pending || i === items.length - 1} onClick={() => act(() => moveFaq(slug, f.id, 1))} className="disabled:opacity-30">↓</button>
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
            <button type="button" onClick={() => setEditing("new")} className="text-sm font-semibold text-seagrass hover:underline">+ {t("faqAdd")}</button>
          )}
        </div>
      )}

      {/* Anyone: ask the team */}
      <div className="mt-8 rounded-2xl bg-[#FBFAF7] p-5">
        <p className="m-0 font-semibold text-dark-slate">{t("askHeading")}</p>
        <p className="m-0 mt-1 text-sm" style={{ color: MUTED }}>{t("askIntro")}</p>
        {sent ? (
          <p className="m-0 mt-3 text-sm font-semibold text-seagrass">{t("askSent")}</p>
        ) : !loggedIn ? (
          <Link href={loginHref} className="mt-3 inline-block rounded-xl border bg-white px-4 py-2 text-sm font-semibold text-dark-slate" style={{ borderColor: LINE }}>{t("askLogin")}</Link>
        ) : asking ? (
          <div className="mt-3 space-y-2">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} autoFocus placeholder={t("faqQuestionPlaceholder")} className={input} style={{ borderColor: LINE }} />
            {error && <p className="m-0 text-xs text-[#C8553D]">{error}</p>}
            <button
              type="button"
              disabled={pending || !question.trim()}
              onClick={() =>
                start(async () => {
                  const r = await askFaqQuestion(slug, question);
                  if ("error" in r) return setError(["empty", "tooLong", "login", "notFound"].includes(r.error) ? t(`error.${r.error}` as "error.empty") : r.error);
                  setSent(true);
                })
              }
              className="rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              style={{ background: ACCENT }}
            >
              {t("askSend")}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className="mt-3 rounded-xl border bg-white px-4 py-2 text-sm font-semibold text-dark-slate" style={{ borderColor: LINE }}>{t("askButton")}</button>
        )}
      </div>
    </div>
  );
}
