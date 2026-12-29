"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { H3, LINK, ORANGE } from "./pageStyle";
import type { OpenFirstTask } from "@/lib/firstTasks";
import { offerFirstTask, takeFirstTask, withdrawOffer } from "./first-task-actions";
import { NEW_ACCOUNT_MAX_OPEN } from "@/lib/firstTaskLimits";

// "Bli en del av drömmen" (#277): the project's open first tasks for someone
// from outside, as step 2 between Följ and Gå med. Logged out, what they
// wrote is kept in localStorage while they log in, and the task opens again
// when they're back (?take=<card>), ready to send.

const SHOWN = 3;
const draftKey = (cardId: string) => `gt:first-task:${cardId}`;

function Chip({ children, token }: { children: React.ReactNode; token?: boolean }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${token ? "bg-[#FFF1C2] text-[#8A5A00]" : "bg-dry-sage/25 text-dark-slate/70"}`}>
      {children}
    </span>
  );
}

function TaskChips({ task }: { task: OpenFirstTask }) {
  const t = useTranslations("FirstTasks");
  return (
    <div className="flex flex-wrap gap-1">
      <Chip token>{t("tokens", { count: task.tokens })}</Chip>
      {task.time && <Chip>⏱ {t(`time_${task.time}`)}</Chip>}
      <Chip>📍 {task.place ?? t("remote")}</Chip>
    </div>
  );
}

function TakeSheet({ task, slug, projectTitle, userId, textLang, onClose, onDone }: {
  task: OpenFirstTask; slug: string; projectTitle: string; userId: string | null; textLang?: string; onClose: () => void; onDone: () => void;
}) {
  const t = useTranslations("FirstTasks");
  const [answer, setAnswer] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locale = useLocale();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Opened from a direct link (?take=) or the task was just taken: back to
  // the task's own button, or the panel if it's gone.
  useDialogFocus(dialogRef, onClose, () =>
    document.querySelector<HTMLElement>(`[data-take-button="${task.id}"]`) ?? document.getElementById("forsta-uppgifter"));
  // Sent: the form and its button are gone, so the confirmation takes focus
  // and names the dialog.
  const doneRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sent) doneRef.current?.focus(); }, [sent]);

  // Back from the login page: what they wrote before.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey(task.id));
      if (raw) {
        const d = JSON.parse(raw) as { answer?: string; message?: string };
        setAnswer(d.answer ?? "");
        setMessage(d.message ?? "");
      }
    } catch {}
  }, [task.id]);

  function submit() {
    setError(null);
    if (!userId) {
      try { localStorage.setItem(draftKey(task.id), JSON.stringify({ answer, message })); } catch {}
      window.location.assign(`/${locale}/login?from=${task.many ? "many" : "task"}&callbackUrl=${encodeURIComponent(`/${locale}/projects/${slug}?take=${task.id}`)}`);
      return;
    }
    startTransition(async () => {
      const res = task.choose ? await offerFirstTask(task.id, answer, message) : await takeFirstTask(task.id, message);
      if ("error" in res) {
        // Someone else was quicker: trying again won't help, so say so.
        const gone = res.error === "Someone already took this task" || res.error === "This task isn't open any more";
        return setError(res.error === "new_account_cap" ? t("newAccountCap", { count: NEW_ACCOUNT_MAX_OPEN }) : gone ? t("alreadyTaken") : t("error"));
      }
      try { localStorage.removeItem(draftKey(task.id)); } catch {}
      // Open to several (#1010): straight to one's own card, where it is done.
      if (task.many) return window.location.assign(`/${locale}/projects/${slug}/tasks?card=${res.cardId ?? task.id}`);
      setSent(true);
      onDone();
    });
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 outline-none sm:rounded-3xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby={sent ? `take-sheet-done-${task.id}` : `take-sheet-${task.id}`} ref={dialogRef} tabIndex={-1}>
        {!sent ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-coral">{t("sheetEyebrow", { project: projectTitle })}</p>
                <p id={`take-sheet-${task.id}`} lang={textLang} className="mt-1 text-2xl font-bold leading-tight text-dark-slate">{task.title}</p>
              </div>
              <button type="button" onClick={onClose} className="-mr-3 -mt-2 grid h-11 w-11 shrink-0 place-items-center text-2xl leading-none text-dark-slate/70" aria-label={t("close")}>×</button>
            </div>
            {task.why && <p lang={textLang} className="text-sm text-dark-slate/70">{task.why}</p>}
            <TaskChips task={task} />
            {task.steps.length > 0 && (
              <ol lang={textLang} className="flex flex-col gap-2.5">
                {task.steps.map((s, i) => (
                  <li key={i} className="flex gap-3 text-[16px] leading-snug text-dark-slate"><span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[color:var(--t)] text-sm font-bold text-[color:var(--c)]">{i + 1}</span><span className="min-w-0 break-words pt-0.5">{s}</span></li>
                ))}
              </ol>
            )}
            <p className="rounded-2xl bg-seagrass/10 p-3 text-sm text-seagrass">
              {t("sheetInfo")} {task.choose && t("sheetInfoChoose")}
            </p>
            <p className="text-sm text-dark-slate/70">{t(task.choose ? "sheetWhoSeesChoose" : task.many ? "sheetWhoSeesMany" : "sheetWhoSeesTake")}</p>
            {task.choose && task.question && (
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-dark-slate">
                {t("questionLabel", { question: task.question })}
                <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} placeholder={t("answerPlaceholder")} className="rounded-xl border border-muted-teal/40 p-3 text-sm font-normal" />
              </label>
            )}
            {!task.many && <label className="flex flex-col gap-1.5 text-sm font-semibold text-dark-slate">
              {t("messageLabel")}
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} placeholder={t("messagePlaceholder")} className="rounded-xl border border-muted-teal/40 p-3 text-sm font-normal" />
            </label>}
            {error && <p className="text-sm text-watermelon">{error}</p>}
            <button type="button" onClick={submit} disabled={pending} className="rounded-full bg-coral px-4 py-3 font-bold text-white hover:bg-coral/90 disabled:opacity-60">
              {pending ? t("sending") : t(task.choose ? "submitOffer" : task.many ? (userId ? "submitMany" : "submitManyLogin") : "submitTake")}
            </button>
            {!userId && <p className="text-center text-xs text-dark-slate/50">{t(task.many ? "loginNoteMany" : "loginNote")}</p>}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <span className="text-5xl" aria-hidden>🤝</span>
            <p id={`take-sheet-done-${task.id}`} ref={doneRef} tabIndex={-1} className="text-2xl font-bold text-dark-slate outline-none">{task.choose ? t("doneOfferTitle") : t("doneTakeTitle")}</p>
            <p className="text-sm leading-relaxed text-dark-slate/70">{task.choose ? t("doneOfferBody") : t("doneTakeBody")}</p>
            <div className="mt-2 flex gap-2">
              {!task.choose && (
                <a href={`/${locale}/projects/${slug}/tasks?card=${task.id}`} className="rounded-full bg-coral px-4 py-2 text-sm font-bold text-white">{t("openTask")}</a>
              )}
              <button type="button" onClick={onClose} className="rounded-full border border-muted-teal/40 px-4 py-2 text-sm font-bold text-dark-slate">{t("close")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// textLang: the language the project's own cards are written in (contentLocale),
// so a Swedish task on the English page is read out as Swedish.
export default function FirstTasksPanel({ tasks, slug, projectTitle, userId, isMember = false, textLang }: { tasks: OpenFirstTask[]; slug: string; projectTitle: string; userId: string | null; /** The team takes tasks on the board. */ isMember?: boolean; textLang?: string }) {
  const t = useTranslations("FirstTasks");
  const router = useRouter();
  const [open, setOpen] = useState<OpenFirstTask | null>(null);
  const [, startTransition] = useTransition();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const handled = useRef<string | null>(null);
  const locale = useLocale();
  // A task open to several (#1010) comes first in the list.
  const boxes = tasks.slice(0, SHOWN);
  const rows = tasks.slice(SHOWN);
  const onBoard = (id: string) => `/${locale}/projects/${slug}/tasks?card=${id}`;

  // ?take=<card> — back from the login page, or from the list of all first
  // tasks (#279), or "Läs om uppgiften" on the start page: open that task.
  // Read from the route's own search params, not window.location: after a
  // link inside the site the page runs this before the address bar has the
  // new URL, and the task never opened (found in the participant-test run
  // on a phone, 2026-12-21).
  const takeId = searchParams.get("take");
  useEffect(() => {
    // A link without take= clears the memory, so the same task's link opens
    // it again later (Codex, afc00e78: take=X → close → take=X did nothing).
    if (!takeId) {
      handled.current = null;
      return;
    }
    if (handled.current === takeId) return;
    handled.current = takeId;
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete("take");
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
    // Also when logged out (from the list of all first tasks): they write
    // first and log in when they send.
    const task = tasks.find((x) => x.id === takeId);
    // Their own card, if they already have one of it.
    if (task?.mine) window.location.assign(`/${locale}/projects/${slug}/tasks?card=${task.mine.id}`);
    else if (task && isMember) window.location.assign(`/${locale}/projects/${slug}/tasks?card=${task.id}`);
    else if (task) setOpen(task);
  }, [takeId, tasks, router, pathname, searchParams, locale, slug, isMember]);

  // With no open tasks left (the last one was just taken) only the sheet's
  // confirmation stays. The sheet keeps its place in the tree either way, so
  // a refresh doesn't remount it and lose "sent".
  return (
    <div id="forsta-uppgifter" tabIndex={-1} className="scroll-mt-24 outline-none">
      {tasks.length > 0 && (
      <>
      {!isMember && <p className="m-0 mt-2 max-w-[680px] text-[17px] leading-relaxed text-dark-slate">{t("panelIntro")}</p>}
      <ul className="m-0 mt-5 grid list-none gap-3 p-0">
        {boxes.map((task) => (
          <li key={task.id} className="flex flex-col justify-between gap-4 rounded-[18px] bg-white p-5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h3 lang={textLang} className={`${H3} hyphens-auto [overflow-wrap:anywhere]`}>{task.title}</h3>
              <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{[task.time && t(`time_${task.time}`), task.place ?? t("remote"), t("tokens", { count: task.tokens })].filter(Boolean).join(" · ")}</p>
              {task.why && <p lang={textLang} className="m-0 mt-1.5 text-[16px] leading-snug text-dark-slate">{task.why}</p>}
            </div>
            <div className="shrink-0">
              {task.mine ? (
                <a href={onBoard(task.mine.id)} className={ORANGE}>{t(task.mine.handedIn ? "seeMine" : "continueMine")}</a>
              ) : isMember ? (
                <a href={onBoard(task.id)} className={LINK}>{t("readTask")}</a>
              ) : task.myOffer === "PENDING" ? (
                <span className="flex items-center gap-2 text-[16px] font-semibold text-dark-slate">
                  ✓ {t("myOffer_PENDING")}
                  <button type="button" onClick={() => startTransition(async () => { await withdrawOffer(task.id); router.refresh(); })} className="min-h-11 font-normal underline underline-offset-4">
                    {t("withdraw")}
                  </button>
                </span>
              ) : task.full ? (
                <span className="text-[16px] text-dark-slate">{t("full")}</span>
              ) : (
                <button type="button" data-take-button={task.id} onClick={() => setOpen(task)} className={ORANGE}>{t("readTask")}</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length > 0 && (
        <>
          <h3 className={`${H3} mt-6`}>{t("moreTasks")}</h3>
          <ul className="m-0 mt-1 list-none p-0">
            {rows.map((task) => {
              const text = (
                <>
                  <span lang={textLang} className="hyphens-auto font-semibold [overflow-wrap:anywhere]">{task.title}</span>
                  <span className="block text-[15px] text-dark-slate/80">{[task.time && t(`time_${task.time}`), task.myOffer === "PENDING" ? t("myOffer_PENDING") : task.full ? t("full") : null].filter(Boolean).join(" · ")}</span>
                </>
              );
              const row = "block min-h-11 w-full py-2.5 text-left text-[16px] leading-snug text-dark-slate hover:underline disabled:no-underline";
              return (
                <li key={task.id} className="border-b border-dark-slate/15 last:border-0">
                  {isMember ? <a href={onBoard(task.id)} className={row}>{text}</a> : (
                    <button type="button" data-take-button={task.id} disabled={task.full && task.myOffer !== "PENDING"} onClick={() => setOpen(task)} className={row}>{text}</button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      </>
      )}
      {open && (
        // Keyed by the task: switching from one to another starts with an
        // empty message, never the one written to the first (Codex, afc00e78).
        <TakeSheet key={open.id} task={open} slug={slug} projectTitle={projectTitle} userId={userId} textLang={textLang} onClose={() => setOpen(null)} onDone={() => router.refresh()} />
      )}
    </div>
  );
}
