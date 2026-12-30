"use client";

import { useEffect, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { Globe, Lock, X } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import type { MentionItem } from "@/components/mentionSuggestion";
import type { ForumPlace } from "@/lib/forum";
import { areaKey, areaName, TITLE_MAX } from "@/lib/forumRules";
import { sendRoomMessage } from "./actions";
import { forumHref, useForumLinks, useFrame } from "./ConversationsFrame";
import { useAreaLabel } from "./ForumHeader";
import { AttachmentPicker, type UploadedAttachment } from "./[roomId]/AttachmentPicker";
import { field, muted, primary, quiet } from "./style";

const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), { ssr: false });

// Your own words on their way from a private conversation to the forum. Kept
// in this tab only, never in the address.
const DRAFT = "gt:forum-draft";
type Draft = { title: string; body: string };
export function saveDraft(draft: Draft) { try { sessionStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* the form opens empty */ } }
function readDraft(): Draft | null { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? "null"); } catch { return null; } }
function dropDraft() { try { sessionStorage.removeItem(DRAFT); } catch { /* nothing to drop */ } }

export default function NewTopic({ place, rooms, roomId, mentionables, onCancel, onSent }: { place: ForumPlace; rooms: ForumPlace["rooms"]; roomId: string | null; mentionables: MentionItem[]; onCancel: () => void; onSent: () => void }) {
  const t = useTranslations("Forum");
  const tRoom = useTranslations("OnePlace.talk");
  const label = useAreaLabel();
  const router = useRouter();
  const { forums } = useFrame();
  const links = useForumLinks(place);
  const [carried, setCarried] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [editor, setEditor] = useState(0);
  const [room, setRoom] = useState(rooms.find((r) => r.id === roomId)?.id ?? rooms[0].id);
  const [files, setFiles] = useState<UploadedAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    const draft = readDraft();
    if (!draft) return;
    setCarried(true); setTitle(draft.title); setBody(draft.body); setEditor((n) => n + 1);
  }, []);

  const moveTo = (value: string) => {
    const f = forums.find((x) => `${x.kind}:${x.slug}` === value);
    if (!f) return;
    saveDraft({ title, body });
    router.push(`${forumHref(f)}&nytt=1`);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setError(null);
    start(async () => {
      try {
        const sent = await sendRoomMessage(room, body.replace(/<[^>]*>/g, "").trim() ? body : "", undefined, files.map((f) => f.id), title);
        dropDraft();
        router.push(links.topic(room, sent.id));
        onSent();
        router.refresh();
      } catch { setError(t("failed")); }
    });
  };

  return (
    <form data-new-topic onSubmit={submit} className="space-y-3 rounded-[20px] bg-[#EEF4F0] p-4 sm:p-5">
      {carried && <p className="text-base text-dark-slate">{t("carried")}</p>}
      {carried && forums.length > 1 && (
        <label className="block text-base font-semibold text-dark-slate">{t("whichProject")}
          <select value={`${place.kind}:${place.slug}`} onChange={(e) => moveTo(e.target.value)} className={`${field} mt-1 font-normal`}>
            {forums.map((f) => <option key={`${f.kind}:${f.slug}`} value={`${f.kind}:${f.slug}`}>{f.name}</option>)}
          </select>
        </label>
      )}
      <label className="block text-base font-semibold text-dark-slate">{t("titleLabel")}
        <input autoFocus value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder={place.isMember ? t("emptyAsk") : tRoom("guestPlaceholder")} className={`${field} mt-1 font-normal`} />
      </label>
      <div>
        <p className="mb-1 text-base font-semibold text-dark-slate">{t("bodyLabel")}</p>
        <RichTextEditor key={editor} content={body} onChange={setBody} compact collapsibleToolbar ariaLabel={t("bodyLabel")} mentionables={mentionables} trailingControls={!place.isMember ? undefined :
          <>
            <AttachmentPicker variant="image" projectId={place.projectId} organisationId={place.organisationId} disabled={busy} onUploaded={(f) => setFiles((p) => [...p, f])} onError={setError} />
            <AttachmentPicker projectId={place.projectId} organisationId={place.organisationId} disabled={busy} onUploaded={(f) => setFiles((p) => [...p, f])} onError={setError} />
          </>
        } />
        {files.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {files.map((f) => <li key={f.id}><button type="button" onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))} aria-label={t("removeFile", { name: f.name })} className="inline-flex min-h-9 max-w-[240px] items-center gap-1.5 rounded-full bg-white px-3 text-[15px] text-dark-slate"><span className="truncate">{f.name}</span> <X className="h-4 w-4 shrink-0" aria-hidden /></button></li>)}
          </ul>
        )}
      </div>
      {rooms.length > 1 && (
        <div role="group" aria-label={t("whereLabel")} className="flex flex-wrap gap-2">
          {rooms.map((r) => <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => setRoom(r.id)} className={`min-h-10 rounded-full px-4 text-[15px] font-semibold ${room === r.id ? "bg-dark-slate text-white" : "bg-white text-dark-slate"}`}>{label(areaKey(r.name), areaName(r.name))}</button>)}
        </div>
      )}
      {error && <p role="alert" className="text-base font-semibold text-watermelon">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" data-main-action disabled={!title.trim() || busy} className={primary}>{t("publish")}</button>
        <button type="button" onClick={() => { dropDraft(); onCancel(); }} className={quiet}>{t("cancel")}</button>
        <span className={`flex items-center gap-1.5 text-[15px] ${muted}`}>{place.open ? <Globe className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />} {place.open ? t("allCanRead") : place.kind === "org" ? t("orgCanRead") : t("teamCanRead")}</span>
      </div>
    </form>
  );
}
