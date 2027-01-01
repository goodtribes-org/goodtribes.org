"use client";

// A task on its card (#990): what is to be done first, one clear button by
// state, and the settings last under Fler val. New cards have their own form
// (NewCardForm). Every write goes through the board's own actions, so who
// may do what and what is paid is decided there, never here.

import React, { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, Check, ChevronDown, Clock, HandHelping, MapPin, MessageCircle, Pencil, Plus, Settings2, Star, Trash2, Undo2, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { abandonCard, approveHandIn, claimCard, handInFromCard, loadCardNow, sendBackCard, setCardOpenToPublic, toggleSubtask, updateCard } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import { setCardNeedsHelp } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/help-actions";
import { saveFirstTask } from "@/app/[locale]/projects/[slug]/first-task-actions";
import { isForOthers } from "@/lib/microTask";
import { takeCard } from "@/app/[locale]/projects/[slug]/arbetsyta/path-actions";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import CardAiHelp from "@/components/CardAiHelp";
import CardAwaitingDecision from "@/components/CardAwaitingDecision";
import CardDialog from "@/components/CardDialog";
import CardHelpToggle from "@/components/CardHelpToggle";
import FirstTaskEditor from "@/components/FirstTaskEditor";
import GithubCardMeta from "@/components/GithubCardMeta";
import KanbanCardModalSubtasks from "@/components/KanbanCardModalSubtasks";
import TaskTalk, { Bubble } from "@/components/TaskTalk";
import { NEW_ACCOUNT_MAX_OPEN } from "@/lib/firstTaskLimits";
import { takeHandInDraft } from "@/components/HowDidItGo";
import { cardSeen, CATEGORY_META, PRIORITY_LABEL_KEYS, PRIORITY_META, toDateInput, type Card, type Comment, type Member, type PayoutAnswer, type Subtask } from "@/components/kanbanShared";
import { CATEGORY_LABEL_KEYS } from "@/lib/kanbanCategories";
import { stepHref } from "@/lib/phaseProgress";
import { getPriorityTokenValue } from "@/lib/priorityTokens";
import { DISPLAY_PHASES, getChecklistForPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { htmlToPreviewText } from "@/lib/renderBody";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { isLastStep, onePayee, resultComment, taskView } from "@/lib/taskCardRules";
import { mayFinish } from "@/lib/ownApprovalRules";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[16px] font-bold disabled:opacity-50";
const SOLID = `${BTN} bg-[var(--c)] text-white hover:opacity-90`;
const LINE = `${BTN} border-2 border-[var(--c)] bg-white text-[var(--c)] hover:bg-[var(--t)]`;
const SOFT = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-bold ${INK} hover:bg-[#EEF2EF] disabled:opacity-50`;
const FIELD = "min-h-11 w-full min-w-0 rounded-xl border border-[#8B9891] bg-white px-3 text-[16px] font-normal text-[#1D2B26]";

type Panel = "finish" | "help" | "back" | "delete";

function TaskCardImpl({ card, project, members, currentUserId, isMember, isLead, mayOwn, panel = false, onClose, onSaved, onMoved, onPayout, onDelete, onAdd }: {
  card: Card;
  project: { title: string; color: string };
  members: Member[];
  currentUserId: string | null;
  isMember: boolean;
  isLead: boolean;
  /** May approve their own tasks (#1113). */
  mayOwn: boolean;
  panel?: boolean;
  onClose: () => void;
  onSaved: (cardId: string, patch: Partial<Card>) => void;
  onMoved: (cardId: string, column: string) => void;
  /** Opens the board's payout dialog: who gets what, before it is approved. */
  /** Shows who gets what, and answers with how it went. `handIn`: a lead finishing shared work, with their words. */
  onPayout: (card: Card, seen: string, handIn?: string) => Promise<PayoutAnswer>;
  onDelete: (cardId: string) => void;
  onAdd?: (card: Card) => void;
}) {
  const t = useTranslations("TaskCard");
  const tOld = useTranslations("KanbanCardModal");
  const tShared = useTranslations("KanbanShared");
  const tBoard = useTranslations("Kanban");
  const tFirst = useTranslations("FirstTasks");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const locale = useLocale();
  const [c, setC] = useState(card);
  const [ask, setAsk] = useState<Panel>();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [editSteps, setEditSteps] = useState(false);
  const [newStep, setNewStep] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  // Ett projekt, en plats (#1073): where the task just taken is found again.
  const onePlace = useOnePlace();
  const [taken, setTaken] = useState(false);
  const talk = useRef<HTMLTextAreaElement>(null);

  const steps = useMemo(() => c.subtasks ?? [], [c.subtasks]);
  const viewer = currentUserId ? { userId: currentUserId, isLead, mayOwn } : null;
  const view = taskView(c, currentUserId, mayFinish(c, viewer));
  // Finished now, with what is left ticked by me: done at once, or for someone else to approve?
  const alone = mayFinish({ ...c, subtasks: steps.map((s) => (s.done ? s : { ...s, completedById: currentUserId })) }, viewer);
  const locked = view === "github";
  const forOthers = isForOthers(c, currentUserId);
  const mine = !!currentUserId && c.assigneeId === currentUserId;
  const canWork = !locked && (isMember || (mine && !!c.openToPublic));
  const canDelete = !locked && !!currentUserId && (currentUserId === c.createdById || isLead);
  const tokens = c.lockedTokenValue ?? getPriorityTokenValue(c.priority);
  const who = c.assignee?.name ?? members.find((m) => m.id === c.assigneeId)?.name ?? t("someone");
  const result = resultComment(c, c.comments ?? []);
  const faces = useMemo(() => new Map([...members, ...(card.assignee ? [card.assignee] : [])].map((m) => [m.id, m.image])), [members, card.assignee]);
  // GoodTribes' own agents: their tokens go to the foundation, so the payout dialog says it.
  const byAgent = !!c.assignee?.image?.startsWith("/agents/");
  // Words from someone other than who gets the pay: the dialog shows who gets what first.
  const payee = byAgent || (result && result.authorId !== c.assigneeId) ? null : onePayee({ forManyFromId: c.forManyFromId, assigneeId: c.assigneeId, tokens, steps });
  const seen = cardSeen(c);
  const step = c.phase && c.stepKey && tStep.has(c.stepKey as "about") ? tStep(c.stepKey as "about") : null;
  const date = (d: Date | string) => new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" }).format(new Date(d));

  const patch = (p: Partial<Card>) => {
    setC((prev) => ({ ...prev, ...p }));
    onSaved(card.id, p);
  };
  const moved = (column: string) => {
    setC((prev) => ({ ...prev, column }));
    onMoved(card.id, column);
  };
  const open = (p: Panel | undefined, keep = "") => { setAsk(p); setText(keep); setError(undefined); };
  // The board's own sentences are Swedish; its codes are English and say nothing to a reader.
  const why = (e: unknown) => (e === "gone" || e === "changed" || e === "not_yours" || e === "own_dream" || e === "for_many" || e === "blocked" ? t(e) : e === "This task is waiting on another task" ? t("blocked") : e === "new_account_cap" ? tFirst("newAccountCap", { count: NEW_ACCOUNT_MAX_OPEN }) : typeof e === "string" && locale === "sv" && /[åäö]/i.test(e) ? e : t("failed"));

  /** Runs something against the server; it returns an error to show, or nothing. */
  async function run(act: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    const bad = await act().catch(() => t("failed"));
    setBusy(false);
    if (bad) setError(bad);
  }
  const failed = (res: unknown): string | undefined => (res && typeof res === "object" && "error" in res && res.error ? why(res.error) : undefined);

  // Refused because the card had changed: show it as it is now. What the
  // person wrote stays in its box.
  async function refused(e: unknown): Promise<string> {
    if (e === "gone" || e === "changed" || e === "not_yours") {
      const now = (await loadCardNow(card.id).catch(() => null)) as Card | null;
      if (now) { patch(now); onMoved(card.id, now.column); }
    }
    return why(e);
  }

  const take = () => run(async () => {
    const res = isMember ? await takeCard(card.id) : await claimCard(card.id);
    const bad = failed(res);
    if (bad) return "error" in res && ["taken", "Someone already claimed this task"].includes(String(res.error)) ? t("taken") : bad;
    // Open to several (#1010): this one stays, and one's own card opens.
    if (c.forMany) {
      const own = "cardId" in res ? res.cardId : "card" in res ? res.card?.id : undefined;
      window.location.assign(`/${locale}/projects/${card.projectSlug}/tasks?card=${own ?? card.id}`);
      return;
    }
    const me = members.find((m) => m.id === currentUserId) ?? null;
    patch({ assigneeId: currentUserId, assignee: me ?? (currentUserId ? { id: currentUserId, name: t("you") } : null) });
    setTaken(true);
  });
  const giveBack = () => run(async () => {
    const res = isMember && !c.forManyFromId ? await updateCard(card.id, { assigneeId: null }) : await abandonCard(card.id);
    const bad = failed(res);
    if (bad) return bad;
    // The task is still open for others; one's own card of it is gone.
    if (c.forManyFromId) return window.location.assign(`/${locale}/projects/${card.projectSlug}/tasks`);
    patch({ assigneeId: null, assignee: null, claimedAt: null });
    setTaken(false);
  });

  // The last step ticked hands the card in on the server, so for whoever has
  // the task it first becomes the question how it went.
  const tick = (s: Subtask) => {
    if (!s.done && mine && isLastStep(steps, s.id)) return open("finish", takeHandInDraft(card.id));
    return run(async () => {
      const done = !s.done;
      const next = steps.map((x) => (x.id === s.id ? { ...x, done, completedById: done ? currentUserId : null } : x));
      patch({ subtasks: next });
      const bad = failed(await toggleSubtask(s.id, done).catch(() => ({ error: "x" })));
      if (bad) { patch({ subtasks: steps }); return bad; }
      if (done && next.every((x) => x.done) && c.column !== "REVIEW") {
        const now = (await loadCardNow(card.id).catch(() => null)) as Card | null;
        if (now) patch(now);
        moved(now?.column ?? "REVIEW");
      }
    });
  };

  const finish = () => run(async () => {
    const all = steps.map((x) => (x.done ? x : { ...x, done: true, completedById: currentUserId }));
    const shared = alone && !onePayee({ forManyFromId: c.forManyFromId, assigneeId: c.assigneeId, tokens, steps: all });
    if (shared) {
      // Shared work done by a lead: show who gets what before anything is saved.
      const res = await onPayout({ ...c, subtasks: all }, seen, text);
      if (res.cancelled) return;
      if (res.error) return refused(res.error);
      moved("DONE");
      return onClose();
    }
    const res = await handInFromCard(card.id, text, seen);
    if (!res.ok) return refused(res.error);
    patch({ subtasks: all, needsHelpAt: null, needsHelpNote: null, handInCommentId: res.comment?.id ?? null, ...(res.comment ? { comments: [...(c.comments ?? []), res.comment as Comment] } : {}) });
    moved(res.column);
    setText("");
    setAsk(undefined);
  });
  const approve = (choose = !payee) => run(async () => {
    if (choose) {
      const res = await onPayout(c, seen);
      if (res.cancelled) return;
      if (res.error) return refused(res.error);
      moved("DONE");
      return onClose();
    }
    const res = await approveHandIn(card.id, seen);
    if ("error" in res) return refused(res.error);
    moved(res.card.column);
  });
  const sendBack = () => run(async () => {
    const res = await sendBackCard(card.id, text, seen);
    if ("error" in res) return refused(res.error);
    patch({ comments: [...(c.comments ?? []), res.comment as Comment] });
    moved("DOING");
    open(undefined);
  });
  const askHelp = () => run(async () => {
    const res = await setCardNeedsHelp(card.projectSlug, card.id, true, text);
    if ("error" in res) return t("failed");
    patch({ needsHelpAt: new Date().toISOString(), needsHelpNote: text.trim() || null });
    open(undefined);
  });
  // One choice under Fler val, shown and saved as it is made. These never wait
  // for each other: leaving a date for the next field must not lose that click.
  const keep = async (p: Partial<Card>, act: () => Promise<unknown>) => {
    const before = Object.fromEntries(Object.keys(p).map((k) => [k, c[k as keyof Card]])) as Partial<Card>;
    patch(p);
    setSaved(false);
    setError(undefined);
    const bad = failed(await act().catch(() => ({ error: "x" })));
    if (bad) { patch(before); setError(bad); } else setSaved(true);
  };
  const choose = (data: Parameters<typeof updateCard>[1], p: Partial<Card>) => keep(p, () => updateCard(card.id, data));

  const status = { github: "GitHub", free: t(!isMember && !c.openToPublic ? "statusTeam" : c.forMany ? "statusMany" : c.column === "BACKLOG" ? "statusWish" : "statusFree"), mine: t("statusMine"), theirs: t("statusTheirs", { name: who }), handedIn: t("statusHandedIn"), approve: t("statusApprove"), done: t("statusDone") }[view];
  const wrap = panel ? "px-5" : "px-5 sm:px-8";
  // Someone from outside reads it but may not take it: how to ask is what they can do here.
  const forTeam = !editing && view === "free" && !isMember && !c.openToPublic;
  const showFooter = !forTeam && !editing && !locked && !(c.forManyFromId && !c.assigneeId) && ((view === "free" && (canWork || !!c.openToPublic)) || view === "mine" || view === "approve" || (view === "handedIn" && mine));

  return (
    <CardDialog label={c.title} panel={panel} onClose={onClose}>
      <div style={{ "--c": project.color, "--t": `color-mix(in oklab, ${project.color} 12%, white)` } as CSSProperties} className="contents">
        <div className={`min-h-0 flex-1 overflow-y-auto pb-5 pt-4 ${panel ? "" : "sm:pt-6"} ${wrap}`}>
          <div className="flex items-center gap-3">
            <p className="m-0 min-w-0 flex-1 text-[15px] font-semibold text-[var(--c)]">
              {project.title}
              {step && <> · <Link href={stepHref(card.projectSlug, c.phase as ProjectPhaseValue, { key: c.stepKey! })} aria-label={tOld("openStep", { step })} className="underline underline-offset-4 hover:no-underline">{step}</Link></>}
            </p>
            <button type="button" onClick={onClose} aria-label={tOld("closeAria")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#EEF2EF] hover:bg-[#E2E8E4]"><X aria-hidden className={`h-5 w-5 ${INK}`} /></button>
          </div>

          {editing ? (
            <EditText card={c} canWhy={isLead} busy={busy} error={error} onCancel={() => { setEditing(false); setError(undefined); }} onSave={(title, description, reason) => run(async () => {
              const bad = failed(await updateCard(card.id, { title, description }));
              if (bad) return bad;
              patch({ title, description: description || null });
              if (isLead && reason !== (c.firstTaskWhy ?? "")) {
                const no = failed(await saveFirstTask(card.id, !!c.openToPublic, { why: reason, time: c.firstTaskTime, place: c.firstTaskPlace, choose: !!c.firstTaskChoose, question: c.firstTaskQuestion, maxOffers: c.firstTaskMaxOffers, many: !!c.forMany, wasMany: !!c.forMany }));
                if (no) return no;
                patch({ firstTaskWhy: reason || null });
              }
              setEditing(false);
            })} />
          ) : (
            <>
              <h2 className={`${display} m-0 mt-1 break-words text-[26px] font-bold leading-[1.15] ${panel ? "" : "sm:text-[31px]"} ${INK}`}>{c.title}</h2>
              <p className={`m-0 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] ${INK}`}>
                <span className={`rounded-full px-3 py-1 font-bold ${view === "done" ? "bg-[var(--c)] text-white" : "bg-[var(--t)] text-[var(--c)]"}`}>{status}</span>
                {c.needsHelpAt && view !== "done" && <span className="rounded-full bg-[#FFE2A8] px-3 py-1 font-bold text-[#5C3A00]">{t("statusHelp")}</span>}
                {c.dueDate && view !== "done" && <Fact icon={<CalendarDays aria-hidden className="h-4 w-4" />}>{t("due", { date: date(c.dueDate) })}</Fact>}
                {c.firstTaskTime && <Fact icon={<Clock aria-hidden className="h-4 w-4" />}>{tFirst(`time_${c.firstTaskTime}` as "time_HOUR1")}</Fact>}
                {c.firstTaskPlace && <Fact icon={<MapPin aria-hidden className="h-4 w-4" />}>{c.firstTaskPlace}</Fact>}
                {!locked && <span className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-[#7A4B00]"><Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{tokens} TT</span>}
              </p>
              {locked && <div className="mt-4 rounded-2xl bg-[#EEF2EF] p-4 text-[15px]">{tOld("githubMirroredNotice")}<GithubCardMeta card={c} /></div>}
              {!!c.waitingOn?.length && <p className={`m-0 mt-4 rounded-2xl bg-[#FFF1D6] p-4 text-[16px] ${INK}`}>{tBoard("waitingOnTooltip", { titles: c.waitingOn.join(", ") })}</p>}
              {view === "done" && !byAgent && payee && <p role="status" className="m-0 mt-4 rounded-2xl bg-[var(--t)] p-4 text-[17px] font-semibold leading-snug text-[#1D2B26]">{mine ? t("doneYou", { count: payee.tokens }) : t("doneOther", { name: who, count: payee.tokens })}</p>}
              {c.needsHelpAt && view !== "done" && canWork && <div className="mt-4 grid gap-2 rounded-2xl bg-[#FFF1D6] p-4"><CardHelpToggle card={c} onSaved={patch} /></div>}

              {onePlace && taken && view === "mine" && <p role="status" className="m-0 mt-4 rounded-2xl bg-[var(--t)] p-4 text-[17px] font-semibold leading-snug text-[#1D2B26]">{t("takenWhere")}</p>}

              <div data-task-body className="mt-6 grid gap-6">
                <div data-task-main className="contents">
                {result && <Block title={result.authorId === currentUserId ? t("resultYou") : t("result", { name: result.author.name ?? t("someone") })}><Bubble name={result.author.name ?? who} image={faces.get(result.authorId)}>{htmlToPreviewText(result.body)}</Bubble></Block>}
                {c.firstTaskWhy && <Block title={t("why")}><p className={`m-0 text-[17px] leading-relaxed ${INK}`}>{c.firstTaskWhy}</p></Block>}
                {c.description && <Block title={t("what")}><div className={`prose max-w-none break-words text-[17px] leading-relaxed ${INK}`} dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.description) }} /></Block>}
                {(steps.length > 0 || editSteps) && (
                  <Block title={t(view === "mine" ? "stepsYou" : view === "free" ? "steps" : "stepsOther")}>
                    {editSteps ? (
                      <>
                        <KanbanCardModalSubtasks
                          subtasks={steps}
                          onChange={(next) => { setC((prev) => { const list = typeof next === "function" ? next(prev.subtasks ?? []) : next; queueMicrotask(() => onSaved(card.id, { subtasks: list })); return { ...prev, subtasks: list }; }); }}
                          newSubtaskInput={newStep}
                          onNewSubtaskInputChange={setNewStep}
                          canEdit
                          cardId={card.id}
                          currentUserId={currentUserId}
                          canDeleteSubtask={(s) => canDelete || s.id.startsWith("temp-")}
                          onAdd={onAdd}
                        />
                        <button type="button" onClick={() => setEditSteps(false)} className={`${LINE} mt-3`}>{t("stepsDone")}</button>
                      </>
                    ) : (
                      <ul className="m-0 grid list-none gap-0.5 p-0">
                        {steps.map((s, i) => {
                          const off = !canWork || (!!c.forManyFromId && !mine) || busy || view === "free" || view === "done" || (c.column === "REVIEW" && s.done);
                          return (
                            <li key={s.id}>
                              <label className={`flex min-h-12 items-center gap-3 rounded-xl px-1 text-[17px] leading-snug ${off ? "" : "cursor-pointer hover:bg-[#F4F7F5]"} ${s.done ? "text-[#56605B]" : INK}`}>
                                <input type="checkbox" checked={s.done} disabled={off} onChange={() => void tick(s)} className="peer sr-only" />
                                <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[15px] font-bold peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 ${s.done ? "border-[var(--c)] bg-[var(--c)] text-white" : view === "free" ? "border-[var(--t)] bg-[var(--t)] text-[var(--c)]" : "border-[#8B9891] bg-white"}`}>{s.done ? <Check className="h-4 w-4" strokeWidth={3} /> : view === "free" ? i + 1 : null}</span>
                                <span className="min-w-0 break-words">{s.title}</span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Block>
                )}
                {/* Nothing written yet: a way to fill it in, for whoever may. */}
                {canWork && isMember && view !== "done" && (!c.description || steps.length === 0) && !editSteps && (
                  <div className="-ml-3 flex flex-wrap gap-1">
                    {!c.description && <button type="button" onClick={() => setEditing(true)} className={SOFT}><Plus aria-hidden className="h-4 w-4" />{t("addText")}</button>}
                    {steps.length === 0 && <button type="button" onClick={() => setEditSteps(true)} className={SOFT}><Plus aria-hidden className="h-4 w-4" />{t("addSteps")}</button>}
                  </div>
                )}
                {isMember && !locked && <CardAiHelp cardId={card.id} canAsk={view !== "done" && !c.forMany} />}
                </div>
                <TaskTalk card={c} hideId={result?.id} faces={faces} currentUserId={currentUserId} canTalk={isMember || (mine && !!c.openToPublic)} inputRef={talk} onChange={patch} />
              </div>

              {canWork && (
                <details className="group mt-6 border-t border-[#DDE4E0] pt-2">
                  <summary className={`flex min-h-12 cursor-pointer list-none items-center gap-2 text-[16px] font-bold ${INK} [&::-webkit-details-marker]:hidden`}><Settings2 aria-hidden className="h-5 w-5" />{t("more")}<ChevronDown aria-hidden className="ml-auto h-5 w-5 group-open:rotate-180" /></summary>
                  <div className={`grid gap-4 pb-2 pt-2 ${panel ? "" : "sm:grid-cols-2"}`}>
                    {isMember && (
                      <>
                        {!c.forMany && !c.forManyFromId && <Field label={t("whoDoes")}>
                          <select value={c.assigneeId ?? ""} onChange={(e) => { const id = e.target.value || null; void choose({ assigneeId: id }, { assigneeId: id, assignee: members.find((m) => m.id === id) ?? null }); }} className={FIELD}>
                            <option value="">{t("whoever")}</option>
                            {members.filter((m) => m.id === c.assigneeId || !isForOthers(c, m.id)).map((m) => <option key={m.id} value={m.id}>{m.name ?? t("someone")}</option>)}
                            {/* A helper or an agent isn't in the team's list, but has the card. */}
                            {c.assigneeId && !members.some((m) => m.id === c.assigneeId) && <option value={c.assigneeId}>{who}</option>}
                          </select>
                        </Field>}
                        <Field label={t("partOf")}>
                          <select value={c.phase ? (c.stepKey ? `${c.phase}:${c.stepKey}` : c.phase) : ""} onChange={(e) => { const [phase, stepKey] = e.target.value.split(":"); const s = { phase: phase || null, stepKey: stepKey || null }; void choose({ step: s }, s); }} className={FIELD}>
                            <option value="">{tOld("stepNone")}</option>
                            {DISPLAY_PHASES.map((p) => (
                              <optgroup key={p.value} label={tPhase(p.value)}>
                                <option value={p.value}>{tPhase(p.value)}: {tOld("stepPhaseOnly").toLowerCase()}</option>
                                {getChecklistForPhase(p.value).map((i) => <option key={i.key} value={`${p.value}:${i.key}`}>{tStep(i.key as "about")}</option>)}
                              </optgroup>
                            ))}
                          </select>
                        </Field>
                      </>
                    )}
                    <DateField label={t("startDate")} value={c.startDate} onPick={(v) => void choose({ startDate: v }, { startDate: v })} />
                    <DateField label={t("dueDate")} value={c.dueDate} onPick={(v) => void choose({ dueDate: v }, { dueDate: v })} />
                    {isLead && (
                      <Field label={t("priority")}>
                        <select value={c.priority} onChange={(e) => void choose({ priority: e.target.value }, { priority: e.target.value, ...(c.priorityLockedAt ? { lockedTokenValue: getPriorityTokenValue(e.target.value) } : {}) })} className={FIELD}>
                          {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{tShared(PRIORITY_LABEL_KEYS[k] as "priorityLow")}, {v.tokenValue} TT</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label={t("category")}>
                      <select value={c.category ?? ""} onChange={(e) => void choose({ category: e.target.value || null }, { category: e.target.value || null })} className={FIELD}>
                        <option value="">{tOld("categoryNone")}</option>
                        {Object.keys(CATEGORY_META).map((k) => <option key={k} value={k}>{tShared(CATEGORY_LABEL_KEYS[k] as "categoryTeknik")}</option>)}
                      </select>
                    </Field>
                    <div className={`grid gap-4 ${panel ? "" : "sm:col-span-2"}`}>
                      {isLead && !c.forManyFromId && (
                        <div>
                          <label className={`flex min-h-11 cursor-pointer items-center gap-3 text-[16px] ${INK}`}>
                            <input type="checkbox" checked={!!c.openToPublic} className="h-5 w-5 accent-[var(--c)]" onChange={(e) => { const next = e.target.checked; void keep({ openToPublic: next, ...(next ? {} : { forMany: false }) }, () => setCardOpenToPublic(card.id, next)); }} />
                            {t("openToAll")}
                          </label>
                          {c.openToPublic && <FirstTaskEditor card={c} onSaved={patch} />}
                        </div>
                      )}
                      <div className="grid gap-1.5 text-[15px]"><CardAwaitingDecision card={c} onSaved={patch} /></div>
                      {view !== "mine" && view !== "done" && !c.needsHelpAt && <div className="grid gap-1.5 text-[15px]"><CardHelpToggle card={c} onSaved={patch} /></div>}
                    </div>
                    <div className={`-ml-3 flex flex-wrap gap-1 ${panel ? "" : "sm:col-span-2"}`}>
                      <button type="button" onClick={() => setEditing(true)} className={SOFT}><Pencil aria-hidden className="h-4 w-4" />{t("editText")}</button>
                      {steps.length > 0 && <button type="button" onClick={() => setEditSteps(true)} className={SOFT}><Pencil aria-hidden className="h-4 w-4" />{t("editSteps")}</button>}
                      {view === "approve" && payee && !c.forManyFromId && <button type="button" disabled={busy} onClick={() => approve(true)} className={SOFT}><Star aria-hidden className="h-4 w-4" />{t("whoGets")}</button>}
                      {view === "mine" && <button type="button" disabled={busy} onClick={giveBack} className={SOFT}><Undo2 aria-hidden className="h-4 w-4" />{t("giveBack")}</button>}
                      {canDelete && <button type="button" onClick={() => open("delete")} className={`${SOFT} !text-[#A12B1B]`}><Trash2 aria-hidden className="h-4 w-4" />{t("remove")}</button>}
                    </div>
                    {ask === "delete" && (
                      <div className={`rounded-2xl bg-[#FDECE8] p-4 ${panel ? "" : "sm:col-span-2"}`}>
                        <p className={`m-0 mb-3 text-[16px] font-bold ${INK}`}>{t("deleteAsk")}</p>
                        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { onDelete(card.id); onClose(); }} className={`${BTN} bg-[#A12B1B] text-white`}>{t("deleteYes")}</button><button type="button" autoFocus onClick={() => open(undefined)} className={LINE}>{t("cancel")}</button></div>
                      </div>
                    )}
                    <p role="status" className="m-0 min-h-5 text-[15px] font-semibold text-[var(--c)]">{saved ? t("saved") : ""}</p>
                  </div>
                </details>
              )}
            </>
          )}
        </div>

        {(showFooter || forTeam || (error && !editing)) && (
          <div className={`shrink-0 border-t border-[#DDE4E0] bg-white py-4 ${wrap}`}>
            {error && <p role="alert" className="m-0 mb-3 text-[15px] font-semibold text-[#A12B1B]">{error}</p>}
            {/* The card is someone else's now: what was written can still be copied. */}
            {error && text && view !== (ask === "back" ? "approve" : "mine") && <textarea readOnly aria-label={t("yourText")} value={text} rows={3} className={`${FIELD} mb-3 w-full py-2.5`} />}
            {forTeam && (
              <>
                <p className={`m-0 mb-3 text-[15px] ${INK}`}>{t("teamDoes")}</p>
                <Link href={`/projects/${card.projectSlug}/faq`} className={SOLID}>{t("askTeam")}</Link>
              </>
            )}
            {showFooter && view === "free" && forOthers && (
              <>
                <p className={`m-0 text-[17px] font-bold ${INK}`}>{t("forOthers")}</p>
                <p className={`m-0 mb-3 mt-0.5 text-[15px] ${INK}`}>{t("own_dream")}</p>
                {isLead && <Link href={`/projects/${card.projectSlug}/members#bjud-in`} className={SOLID}>{t("inviteSomeone")}</Link>}
              </>
            )}
            {showFooter && view === "free" && !forOthers && (isMember || (currentUserId && !c.firstTaskChoose) ? (
              <>
                <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={take} className={SOLID}>{t("take")}</button>{isMember && <button type="button" onClick={() => talk.current?.focus()} className={SOFT}><MessageCircle aria-hidden className="h-5 w-5" />{t("askFirst")}</button>}</div>
                <p className="m-0 mt-2 text-[14px] text-[#56605B]">{!isMember && c.forMany ? tFirst("sheetWhoSeesMany") : t("canGiveBack")}</p>
              </>
            ) : <Link href={onePlace ? `/projects/${card.projectSlug}?take=${card.id}` : `/projects/${card.projectSlug}/stod#forsta-uppgifter`} className={SOLID}>{t(c.firstTaskChoose ? "signUp" : "take")}</Link>)}
            {showFooter && view === "mine" && !ask && (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy} onClick={() => open("finish", takeHandInDraft(card.id))} className={SOLID}><Check aria-hidden className="h-5 w-5" />{t("finish")}</button>
                {!c.needsHelpAt && <button type="button" onClick={() => open("help")} className={SOFT}><HandHelping aria-hidden className="h-5 w-5" />{t("askHelp")}</button>}
              </div>
            )}
            {view === "mine" && ask === "finish" && (
              <Ask title={t("howTitle")} text={`${steps.some((s) => !s.done) ? `${t("stepsLeft", { count: steps.filter((s) => !s.done).length })} ` : ""}${t(alone ? "howTextLead" : "howText")} ${t("howSaved")}`}>
                <textarea autoFocus aria-label={t("howTitle")} value={text} onChange={(e) => setText(e.target.value)} rows={3} className={`${FIELD} basis-full py-2.5`} />
                <button type="button" disabled={busy || (!alone && !text.trim())} onClick={finish} className={SOLID}>{t(alone ? "finish" : "handIn")}</button>
                <button type="button" onClick={() => open(undefined)} className={LINE}>{t("cancel")}</button>
              </Ask>
            )}
            {view === "mine" && ask === "help" && (
              <Ask title={t("helpTitle")} text={t("helpText")}>
                <textarea autoFocus aria-label={t("helpLabel")} placeholder={t("helpLabel")} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} rows={2} className={`${FIELD} basis-full py-2.5`} />
                <button type="button" disabled={busy} onClick={askHelp} className={SOLID}>{t("helpYes")}</button>
                <button type="button" onClick={() => open(undefined)} className={LINE}>{t("cancel")}</button>
              </Ask>
            )}
            {view === "handedIn" && mine && <div role="status"><p className={`m-0 text-[17px] font-bold ${INK}`}>{t("thanks")}</p><p className={`m-0 mt-0.5 text-[15px] ${INK}`}>{isLead ? t("thanksLead") : payee ? t("thanksText", { count: payee.tokens }) : t("thanksShared")}</p></div>}
            {view === "approve" && ask !== "back" && (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy} onClick={() => approve()} className={SOLID}><Check aria-hidden className="h-5 w-5" />{payee ? (mine ? t("approveYou", { count: payee.tokens }) : t("approveOne", { name: who, count: payee.tokens })) : t("approve")}</button>
                {isLead && <button type="button" onClick={() => open("back")} className={LINE}>{t("missing")}</button>}
                {c.openToPublic && c.assigneeId && !members.some((m) => m.id === c.assigneeId) && <p className={`m-0 basis-full text-[15px] ${INK}`}>{t("approveJoins", { name: who })}</p>}
              </div>
            )}
            {view === "approve" && ask === "back" && (
              <Ask title={t("missingTitle")} text={c.assigneeId && !mine ? t("missingText", { name: who }) : t("missingTextNobody")}>
                <textarea autoFocus aria-label={t("missingTitle")} value={text} onChange={(e) => setText(e.target.value)} rows={3} className={`${FIELD} basis-full py-2.5`} />
                <button type="button" disabled={busy || !text.trim()} onClick={sendBack} className={SOLID}>{t("sendBack")}</button>
                <button type="button" onClick={() => open(undefined)} className={LINE}>{t("cancel")}</button>
              </Ask>
            )}
          </div>
        )}
      </div>
    </CardDialog>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5">{icon}{children}</span>;
}
function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3 className={`m-0 mb-2 text-[19px] font-bold ${INK}`}>{title}</h3>{children}</section>;
}
function Ask({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return <div><p className={`${display} m-0 text-[20px] font-bold ${INK}`}>{title}</p><p className={`m-0 mb-3 mt-0.5 text-[15px] ${INK}`}>{text}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={`grid min-w-0 content-start gap-1.5 text-[15px] font-semibold ${INK}`}>{label}{children}</label>;
}
// Saved when the field is left: a date typed by hand passes through half-written years.
function DateField({ label, value, onPick }: { label: string; value: Date | string | null | undefined; onPick: (v: string | null) => void }) {
  const now = toDateInput(value ?? null);
  const [v, setV] = useState(now);
  return <Field label={label}><input type="date" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== now) onPick(v || null); }} className={FIELD} /></Field>;
}
function EditText({ card, canWhy, busy, error, onSave, onCancel }: { card: Card; canWhy: boolean; busy: boolean; error?: string; onSave: (title: string, description: string, why: string) => void; onCancel: () => void }) {
  const t = useTranslations("TaskCard");
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description ?? "");
  const [why, setWhy] = useState(card.firstTaskWhy ?? "");
  return (
    <form className="mt-2 grid gap-4" onSubmit={(e) => { e.preventDefault(); if (title.trim()) onSave(title.trim(), description.trim(), why.trim()); }}>
      <Field label={t("title")}><input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} className={`${FIELD} text-[18px]`} /></Field>
      {canWhy && <Field label={t("why")}><textarea rows={2} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} className={`${FIELD} py-2.5`} /></Field>}
      <div className={`grid gap-1.5 text-[15px] font-semibold ${INK}`}>{t("what")}<div className="font-normal"><RichTextEditor content={description} onChange={setDescription} /></div></div>
      {error && <p role="alert" className="m-0 text-[15px] font-semibold text-[#A12B1B]">{error}</p>}
      <div className="flex flex-wrap gap-2"><button disabled={busy || !title.trim()} className={SOLID}>{t("save")}</button><button type="button" onClick={onCancel} className={LINE}>{t("cancel")}</button></div>
    </form>
  );
}

export default React.memo(TaskCardImpl);
