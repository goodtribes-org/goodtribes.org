"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Ellipsis, Flag, Globe, Lock, Pencil, Trash2 } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { CONVERSATIONS_CHANGED_EVENT } from "@/components/ConversationsPanel";
import FlagContentButton from "@/components/FlagContentButton";
import PresenceDot from "@/components/PresenceDot";
import { usePresence } from "@/components/usePresence";
import type { MentionItem } from "@/components/mentionSuggestion";
import { BOX, DISPLAY } from "../../projects/[slug]/pageStyle";
import { deleteRoomMessage, editRoomMessage, markRoomRead, toggleReaction } from "../actions";
import { MessageSearchBox } from "../MessageSearchBox";
import { saveDraft } from "../NewTopic";
import { act, backButton, Face, Faces, headRow, muted } from "../style";
import { whenLabel } from "../when";
import { EditMessage, Hearts, MessageBody, reveal, toggled } from "./MessageParts";
import { MessageComposer } from "./MessageComposer";
import type { MessageRow } from "./types";

export type { MessageRow };

type RoomInfo = {
  id: string;
  type: "DM" | "GROUP" | "PROJECT_CHANNEL" | "ORG_CHANNEL" | "IDEA_THREAD" | "AI_INTAKE";
  name: string | null;
  postingPolicy: "ALL_MEMBERS" | "LEADS_ONLY";
  otherUsers: { id: string; name: string | null; image: string | null }[];
  participants: { userId: string; lastReadAt: string }[];
};

type Props = {
  room: RoomInfo;
  initialMessages: MessageRow[];
  currentUserId: string | null;
  canPost: boolean;
  // The conversation's height. By default it fills its box (/messages); pages
  // with content above it say how high it is, so the composer stays on screen.
  heightClass?: string;
  mentionables?: MentionItem[];
  /** You have a forum to take your own words to (#970). */
  canCarry?: boolean;
};

const TYPING_EXPIRY_MS = 4000;
const NEAR_MS = 5 * 60 * 1000;

// A conversation, message by message: private ones, Idéverkstaden and the
// guided start. The projects' forum has its own pages (ForumView, TopicView).
export function RoomShell({ room, initialMessages, currentUserId: me, canPost, mentionables, heightClass = "h-full flex-1", canCarry = false }: Props) {
  const t = useTranslations("Forum");
  const tRoom = useTranslations("RoomShell");
  const locale = useLocale();
  const router = useRouter();
  const target = useSearchParams().get("m");
  const [messages, setMessages] = useState(initialMessages);
  const [menu, setMenu] = useState<string | null>(null);
  const [asking, setAsking] = useState<"delete" | "flag" | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [lit, setLit] = useState(target);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [readAt, setReadAt] = useState(() => Object.fromEntries(room.participants.map((p) => [p.userId, p.lastReadAt])));

  const isPrivate = room.type === "DM" || room.type === "GROUP";
  const other = room.type === "DM" ? room.otherUsers[0] : undefined;
  const presence = usePresence(other ? [other.id] : []);
  const title = room.type === "DM" ? (other?.name ?? "?")
    : room.type === "GROUP" ? (room.name ?? room.otherUsers.map((u) => u.name ?? "?").join(", "))
    : room.type === "AI_INTAKE" ? tRoom("roomTitleAiIntake")
    : (room.name ?? tRoom("roomTitleIdeaSession"));

  useEffect(() => {
    if (me) markRoomRead(room.id).then(() => window.dispatchEvent(new Event(CONVERSATIONS_CHANGED_EVENT))).catch(() => {});
  }, [room.id, me, messages.length]);

  // Newest at the bottom, or the message a link points to.
  const jumped = useRef(false);
  useEffect(() => {
    const hit = !!target && !jumped.current && reveal(target, "center");
    jumped.current = true;
    if (!hit) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [messages.length, target]);
  useEffect(() => {
    const off = setTimeout(() => setLit(null), 2500);
    return () => clearTimeout(off);
  }, []);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const quietNow = (id: string) => { clearTimeout(timers.get(id)); timers.delete(id); setTyping(({ [id]: _gone, ...rest }) => rest); };
    const es = new EventSource(`/api/rooms/${room.id}/sse`);
    es.addEventListener("message", (e) => {
      const data = JSON.parse(e.data);
      if (data.type === "read") { setReadAt((r) => ({ ...r, [data.userId]: data.lastReadAt })); return; }
      if (data.type === "typing") {
        if (data.userId === me) return;
        setTyping((x) => ({ ...x, [data.userId]: data.name ?? tRoom("someoneFallback") }));
        clearTimeout(timers.get(data.userId));
        timers.set(data.userId, setTimeout(() => quietNow(data.userId), TYPING_EXPIRY_MS));
        return;
      }
      const message = data.message as MessageRow | undefined;
      if (!message) return;
      if (data.type === "updated") { setMessages((all) => all.map((m) => (m.id === message.id ? message : m))); return; }
      quietNow(message.authorId);
      setMessages((all) => (all.some((m) => m.id === message.id) ? all : [...all, message]));
    });
    es.addEventListener("close", () => es.close());
    return () => { es.close(); timers.forEach(clearTimeout); };
  }, [room.id, me, tRoom]);

  // What opens under a message at the bottom would be below the edge.
  useEffect(() => { if (menu) reveal(menu, "nearest"); }, [menu, asking]);

  const attempt = (work: () => Promise<unknown>) => start(async () => { setFailed(false); try { await work(); } catch { setFailed(true); } });
  const react = (m: MessageRow, emoji: string) => {
    if (!me) return;
    setMessages((all) => all.map((x) => (x.id === m.id ? toggled(x, emoji, me) : x)));
    attempt(() => toggleReaction(m.id, room.id, emoji));
  };
  const close = () => { setMenu(null); setAsking(null); };
  const carry = (m: MessageRow) => { saveDraft({ title: "", body: m.body }); router.push("/messages?nytt=1"); };

  const lastMine = messages.findLast((m) => m.authorId === me);
  const seen = lastMine ? Object.entries(readAt).filter(([id, at]) => id !== me && at >= lastMine.createdAt).length : 0;
  const names = Object.values(typing);

  return (
    <section aria-label={title} className={`${isPrivate ? BOX : "rounded-[24px] border border-[#E6ECE8] bg-white"} flex min-h-0 min-w-0 flex-col ${heightClass}`}>
      <header className={headRow}>
        {isPrivate && <Link href="/messages?section=chat" aria-label={t("backToPrivate")} className={`${backButton} md:hidden`}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>}
        {other && <span className="relative shrink-0"><Face name={other.name} image={other.image} size={44} />{presence[other.id] && <span className="absolute -bottom-0.5 right-0"><PresenceDot online /></span>}</span>}
        {room.type === "GROUP" && <Faces people={room.otherUsers.slice(0, 3)} />}
        <div className="min-w-0 flex-1">
          <h2 className={`${DISPLAY} truncate text-xl font-bold leading-tight text-dark-slate`}>{title}</h2>
          {isPrivate && <p className={`flex items-center gap-1.5 text-[15px] ${muted}`}><Lock className="h-4 w-4 shrink-0" aria-hidden /> {room.type === "DM" ? t("onlyTwo") : t("onlyYou", { count: room.participants.length })}</p>}
        </div>
        {me && <MessageSearchBox roomId={room.id} placeholder={t("searchHere")} />}
      </header>

      <div ref={list} data-scroller tabIndex={0} role="log" aria-label={t("messages")} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seagrass/40 sm:px-6">
        {messages.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center py-6 text-center">
            {isPrivate && <Faces people={room.otherUsers.slice(0, 4)} size={64} />}
            <p className={`${DISPLAY} mt-4 text-2xl font-bold text-dark-slate`}>{t("here")}</p>
          </div>
        )}
        <ol>
          {messages.map((m, i) => {
            const mine = m.authorId === me;
            const before = messages[i - 1];
            const near = !!before && before.authorId === m.authorId && Date.parse(m.createdAt) - Date.parse(before.createdAt) < NEAR_MS;
            return (
              <li key={m.id} id={`msg-${m.id}`} className={`group flex gap-3 ${near ? "mt-1.5" : "mt-5 first:mt-0"} ${mine ? "justify-end" : ""}`}>
                {!mine && <span className="w-10 shrink-0">{!near && <Face name={m.author.name} image={m.author.image} />}</span>}
                <div className={`flex min-w-0 max-w-[calc(100%-96px)] flex-col lg:max-w-[min(72%,620px)] ${mine ? "items-end" : "items-start"} ${editing === m.id ? "w-full" : ""}`}>
                  {!near && <p className={`mb-1 text-[15px] ${muted}`} suppressHydrationWarning>{!mine && <b className="mr-1.5 font-semibold text-dark-slate">{m.author.name ?? "?"}</b>}{m.isAi && `${t("helper")} · `}{whenLabel(m.createdAt, locale)}</p>}
                  {editing === m.id ? <EditMessage message={m} onCancel={() => setEditing(null)} onSave={(body) => { setEditing(null); attempt(() => editRoomMessage(room.id, m.id, body)); }} /> : (
                    <div className="relative max-w-full">
                      <div className={`rounded-[20px] px-4 py-2.5 transition-shadow ${mine ? "bg-[#D5ECD6]" : "bg-[#F1F5F2]"} ${lit === m.id ? "ring-2 ring-seagrass" : ""}`}><MessageBody message={m} /></div>
                      {me && !m.deletedAt && <button type="button" aria-expanded={menu === m.id} aria-label={t("more")} onClick={() => { setAsking(null); setMenu(menu === m.id ? null : m.id); }} className={`${act} absolute top-1/2 -translate-y-1/2 ${mine ? "right-full mr-1" : "left-full ml-1"} ${menu === m.id ? "" : "md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"}`}><Ellipsis className="h-4 w-4" aria-hidden /></button>}
                    </div>
                  )}
                  {menu === m.id && !asking && (
                    <span className="mt-1 flex flex-wrap rounded-2xl border border-[#D5DDD8] bg-white p-1 shadow-lg">
                      {m.reactions.length === 0 && <Hearts message={m} me={me} label={t("like")} onToggle={(e) => { react(m, e); close(); }} />}
                      {/* Only your own words can leave a private conversation (#970). */}
                      {mine && isPrivate && canCarry && !!m.body && <button type="button" className={act} onClick={() => carry(m)}><Globe className="h-4 w-4" aria-hidden /> {t("takeToForum")}</button>}
                      {mine && <button type="button" className={act} onClick={() => { close(); setEditing(m.id); }}><Pencil className="h-4 w-4" aria-hidden /> {t("edit")}</button>}
                      {mine && <button type="button" className={act} onClick={() => setAsking("delete")}><Trash2 className="h-4 w-4" aria-hidden /> {t("remove")}</button>}
                      {!mine && <button type="button" className={act} onClick={() => setAsking("flag")}><Flag className="h-4 w-4" aria-hidden /> {t("report")}</button>}
                    </span>
                  )}
                  {menu === m.id && asking === "delete" && (
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-[15px] text-dark-slate">{t("removeSure")}
                      <button type="button" onClick={() => { close(); attempt(() => deleteRoomMessage(room.id, m.id)); }} className={`${act} !font-semibold !text-watermelon`}>{t("yesRemove")}</button>
                      <button type="button" onClick={close} className={act}>{t("cancel")}</button>
                    </p>
                  )}
                  {menu === m.id && asking === "flag" && <FlagContentButton targetType="Message" targetId={m.id} startOpen onClose={close} />}
                  {!m.deletedAt && m.reactions.length > 0 && <span className="flex flex-wrap"><Hearts message={m} me={me} onToggle={(e) => react(m, e)} /></span>}
                  {m.id === lastMine?.id && !m.deletedAt && seen > 0 && isPrivate && <span className={`mt-0.5 text-sm ${muted}`}>{room.type === "DM" ? tRoom("seenLabel") : tRoom("seenByCountLabel", { count: seen })}</span>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div role="status" className={`mx-4 shrink-0 text-[15px] sm:mx-6 ${muted}`}>
        {names.length === 1 ? tRoom("typingOneLabel", { name: names[0] }) : names.length === 2 ? tRoom("typingTwoLabel", { name1: names[0], name2: names[1] }) : names.length > 2 ? tRoom("typingSeveralLabel") : null}
        {failed && <span className="font-semibold text-watermelon">{t("failed")}</span>}
      </div>
      {canPost && (
        <div className="shrink-0 p-3 pt-1 sm:px-6 sm:pb-5">
          {room.type === "GROUP" && canCarry && <p className={`mb-1.5 text-[15px] ${muted}`}>{t("groupHint")}</p>}
          <MessageComposer roomId={room.id} mentionables={mentionables} placeholder={other ? t("writeTo", { name: other.name?.split(" ")[0] ?? "" }) : undefined}
            onSent={(m) => setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all, m]))} />
        </div>
      )}
    </section>
  );
}
