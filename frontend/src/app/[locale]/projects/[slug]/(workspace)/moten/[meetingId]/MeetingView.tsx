"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { Link, useRouter } from "@/i18n/navigation";
import { CATEGORY_LABEL_KEYS, CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { MAX_ITEM_DETAIL, MAX_ITEM_TITLE, MAX_MEETING_TITLE, MAX_NOTES, type MeetingItemKindValue } from "@/lib/meetingRules";
import { acceptMeetingItem, addMeetingItem, deleteMeeting, dismissMeetingItem, saveMeeting, suggestMeetingItems } from "../actions";

export type MeetingItemView = {
  id: string;
  kind: MeetingItemKindValue;
  status: "OPEN" | "ACCEPTED" | "DISMISSED";
  title: string;
  detail: string | null;
  category: string | null;
  quote: string | null;
  fromCoach: boolean;
  decisionId: string | null;
  cardId: string | null;
};

const input = "w-full rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-sm";
const primary = "rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-coral/90 disabled:opacity-60";
const quiet = "rounded-full px-3 py-1.5 text-sm text-dark-slate/60 hover:bg-dry-sage/30 hover:text-dark-slate disabled:opacity-40";

function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const tCat = useTranslations("KanbanShared");
  const t = useTranslations("ProjectMeetings");
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("category")} className="rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-sm">
      {CATEGORY_ORDER.map((c) => (
        <option key={c} value={c}>
          {tCat(CATEGORY_LABEL_KEYS[c] as "categoryStrategi")}
        </option>
      ))}
    </select>
  );
}

function Suggestion({ item }: { item: MeetingItemView }) {
  const t = useTranslations("ProjectMeetings");
  const router = useRouter();
  const [title, setTitle] = useState(item.title);
  const [detail, setDetail] = useState(item.detail ?? "");
  const [category, setCategory] = useState(item.category ?? "strategi");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true } | { error: string }>) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if ("error" in res) setError(res.error);
      router.refresh();
    });
  };

  return (
    <li className="rounded-2xl border border-[#E4E4DF] bg-white p-4" data-suggestion={item.kind}>
      <p className="m-0 mb-2 text-xs font-semibold uppercase tracking-wide text-dark-slate/50">{item.kind === "DECISION" ? t("kindDecision") : t("kindCard")}</p>
      <input value={title} maxLength={MAX_ITEM_TITLE} onChange={(e) => setTitle(e.target.value)} aria-label={t("itemTitle")} className={`${input} font-semibold`} />
      <textarea
        value={detail}
        maxLength={MAX_ITEM_DETAIL}
        rows={2}
        placeholder={item.kind === "DECISION" ? t("whyPlaceholder") : t("detailPlaceholder")}
        onChange={(e) => setDetail(e.target.value)}
        aria-label={item.kind === "DECISION" ? t("why") : t("detail")}
        className={`${input} mt-2`}
      />
      {item.quote && (
        <p className="m-0 mt-2 border-l-2 border-muted-teal/50 pl-3 text-sm italic text-dark-slate/60">
          {t("fromNotes")} »{item.quote}«
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.kind === "CARD" && <CategorySelect value={category} onChange={setCategory} />}
        <button type="button" disabled={pending || !title.trim()} className={primary} onClick={() => run(() => acceptMeetingItem(item.id, { title, detail, category }))}>
          {item.kind === "DECISION" ? t("acceptDecision") : t("acceptCard")}
        </button>
        <button type="button" disabled={pending} className={quiet} onClick={() => run(() => dismissMeetingItem(item.id))}>
          {t("dismiss")}
        </button>
        {error && <span className="text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</span>}
      </div>
    </li>
  );
}

function AddItem({ meetingId }: { meetingId: string }) {
  const t = useTranslations("ProjectMeetings");
  const router = useRouter();
  const [kind, setKind] = useState<MeetingItemKindValue | null>(null);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [category, setCategory] = useState("strategi");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!kind) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-full border border-dashed border-muted-teal/60 px-4 py-2 text-sm font-semibold text-dark-slate/70 hover:bg-dry-sage/20" onClick={() => setKind("DECISION")}>
          + {t("addDecision")}
        </button>
        <button type="button" className="rounded-full border border-dashed border-muted-teal/60 px-4 py-2 text-sm font-semibold text-dark-slate/70 hover:bg-dry-sage/20" onClick={() => setKind("CARD")}>
          + {t("addCard")}
        </button>
      </div>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await addMeetingItem(meetingId, { kind: kind!, title, detail, category });
      if ("error" in res) setError(res.error);
      else {
        setKind(null);
        setTitle("");
        setDetail("");
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
      <p className="m-0 mb-2 text-xs font-semibold uppercase tracking-wide text-dark-slate/50">{kind === "DECISION" ? t("kindDecision") : t("kindCard")}</p>
      <input value={title} maxLength={MAX_ITEM_TITLE} autoFocus onChange={(e) => setTitle(e.target.value)} placeholder={kind === "DECISION" ? t("decisionPlaceholder") : t("cardPlaceholder")} aria-label={t("itemTitle")} className={input} />
      <textarea value={detail} maxLength={MAX_ITEM_DETAIL} rows={2} onChange={(e) => setDetail(e.target.value)} placeholder={kind === "DECISION" ? t("whyPlaceholder") : t("detailPlaceholder")} aria-label={kind === "DECISION" ? t("why") : t("detail")} className={`${input} mt-2`} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {kind === "CARD" && <CategorySelect value={category} onChange={setCategory} />}
        <button type="submit" disabled={pending || !title.trim()} className={primary}>
          {kind === "DECISION" ? t("acceptDecision") : t("acceptCard")}
        </button>
        <button type="button" className={quiet} onClick={() => setKind(null)}>
          {t("cancel")}
        </button>
        {error && <span className="text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</span>}
      </div>
    </form>
  );
}

export default function MeetingView({
  slug,
  meetingId,
  initial,
  items,
  suggested,
  aiAvailable,
  canDelete,
}: {
  slug: string;
  meetingId: string;
  initial: { title: string; heldOn: string; notes: string };
  items: MeetingItemView[];
  suggested: boolean;
  aiAvailable: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations("ProjectMeetings");
  const router = useRouter();
  const onePlace = useOnePlace();
  const [title, setTitle] = useState(initial.title);
  const [heldOn, setHeldOn] = useState(initial.heldOn);
  const [notes, setNotes] = useState(initial.notes);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [suggesting, startSuggest] = useTransition();

  const touch = () => {
    setDirty(true);
    setMessage(null);
  };

  async function persist(): Promise<boolean> {
    const res = await saveMeeting(meetingId, { title, heldOn, notes });
    if ("error" in res) {
      setError(res.error);
      return false;
    }
    setDirty(false);
    return true;
  }

  function save() {
    setError(null);
    startSave(async () => {
      if (await persist()) {
        setMessage(t("saved"));
        router.refresh();
      }
    });
  }

  // Saves first, so the coach reads what's on the screen.
  function suggest() {
    setError(null);
    setMessage(null);
    startSuggest(async () => {
      if (dirty && !(await persist())) return;
      const res = await suggestMeetingItems(meetingId);
      if ("error" in res) setError(res.error);
      else setMessage(res.count === 0 ? t("suggestedNone") : t("suggestedSome", { count: res.count }));
      router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(t("deleteConfirm"))) return;
    startSave(async () => {
      const res = await deleteMeeting(meetingId);
      if ("error" in res) setError(res.error);
      else router.push(`/projects/${slug}/moten`);
    });
  }

  const open = items.filter((i) => i.status === "OPEN");
  const done = items.filter((i) => i.status === "ACCEPTED");
  const dismissed = items.filter((i) => i.status === "DISMISSED").length;

  // Beside the notes in one place (#1073), under them otherwise.
  const result = (
    <>
      {open.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-semibold text-dark-slate">{t("toReview", { count: open.length })}</h2>
          <p className="m-0 mb-3 text-sm text-dark-slate/60">{t("toReviewHelp")}</p>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {open.map((i) => (
              <Suggestion key={i.id} item={i} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-dark-slate">{t("fromMeeting")}</h2>
        {done.length === 0 ? (
          <p className="m-0 mb-3 text-sm text-dark-slate/55">{t("nothingYet")}</p>
        ) : (
          <ul className="m-0 mb-4 flex list-none flex-col gap-2 p-0">
            {done.map((i) => {
              const href = i.decisionId ? `/projects/${slug}/tidslinje?beslut=${i.decisionId}` : i.cardId ? `/projects/${slug}/tasks?card=${i.cardId}` : null;
              return (
                <li key={i.id} className="flex items-start gap-3 rounded-xl bg-white px-3 py-2 text-sm">
                  <span className="shrink-0 rounded-full bg-dry-sage/40 px-2 py-0.5 text-xs font-semibold text-dark-slate/70">
                    {i.kind === "DECISION" ? t("kindDecision") : t("kindCard")}
                  </span>
                  {href ? (
                    <Link href={href} className="text-dark-slate hover:underline">
                      {i.title}
                    </Link>
                  ) : (
                    <span className="text-dark-slate/60">{i.title} ({t("removedLater")})</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <AddItem meetingId={meetingId} />
        {dismissed > 0 && <p className="m-0 mt-3 text-xs text-dark-slate/45">{t("dismissedCount", { count: dismissed })}</p>}
      </section>
    </>
  );

  return (
    <div className="mt-3 flex flex-col gap-8">
      {onePlace && <h1 className="sr-only">{initial.title}</h1>}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <input value={title} maxLength={MAX_MEETING_TITLE} onChange={(e) => { setTitle(e.target.value); touch(); }} aria-label={t("title")} className="min-w-0 flex-1 rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-xl font-bold text-dark-slate" />
          <input type="date" value={heldOn} onChange={(e) => { setHeldOn(e.target.value); touch(); }} aria-label={t("heldOn")} className="rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-sm" />
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-dark-slate">{t("notes")}</span>
          <textarea value={notes} maxLength={MAX_NOTES} rows={14} placeholder={t("notesPlaceholder")} onChange={(e) => { setNotes(e.target.value); touch(); }} className={input} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={saving || !dirty} onClick={save} className={primary}>
            {t("save")}
          </button>
          {aiAvailable && (
            <button
              type="button"
              disabled={suggesting || notes.trim().length < 20}
              onClick={suggest}
              className="rounded-full border border-coral/60 px-4 py-1.5 text-sm font-semibold text-coral hover:bg-coral/5 disabled:opacity-50"
            >
              {suggesting ? t("suggesting") : suggested ? t("suggestAgain") : t("suggest")}
            </button>
          )}
          <span className="text-sm text-dark-slate/55">{dirty ? t("unsaved") : message}</span>
          {error && <span className="text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</span>}
          {canDelete && (
            <button type="button" onClick={remove} className={`${quiet} ml-auto`}>
              {t("delete")}
            </button>
          )}
        </div>
        {aiAvailable && <p className="m-0 text-xs text-dark-slate/50">{t("suggestHelp")}</p>}
      </section>

      {onePlace ? <WorkspaceAside title={open.length > 0 ? t("toReview", { count: open.length }) : t("fromMeeting")} orInline><div data-meeting className="flex flex-col gap-8">{result}</div></WorkspaceAside> : result}
    </div>
  );
}
