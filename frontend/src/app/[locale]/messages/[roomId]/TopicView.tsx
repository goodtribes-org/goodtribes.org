"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Flag, Pencil, SquareCheckBig, Trash2, X } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { CONVERSATIONS_CHANGED_EVENT } from "@/components/ConversationsPanel";
import FlagContentButton from "@/components/FlagContentButton";
import type { MentionItem } from "@/components/mentionSuggestion";
import type { ForumPlace } from "@/lib/forum";
import { areaKey, areaName, topicLines } from "@/lib/forumRules";
import { BOX, DISPLAY } from "../../projects/[slug]/pageStyle";
import { deleteRoomMessage, editRoomMessage, markRoomRead, toggleReaction, topicToCard } from "../actions";
import { useForumLinks, useFrame } from "../ConversationsFrame";
import ForumHeader, { useAreaLabel, WhyNotWrite } from "../ForumHeader";
import { act, Face, muted } from "../style";
import { whenLabel } from "../when";
import { EditMessage, Hearts, MessageBody, reveal, toggled } from "./MessageParts";
import { MessageComposer } from "./MessageComposer";
import type { MessageRow } from "./types";

// One topic: the heading, what was written, and the answers under it.
export default function TopicView({ place, roomId, topic: first, answers: initial, focusId, me, mentionables, team = [] }: { place: ForumPlace; roomId: string; topic: MessageRow; answers: MessageRow[]; focusId: string | null; me: string | null; mentionables: MentionItem[]; /** Which of the writers are in the project, when others write too (#1073). */ team?: string[] }) {
  const t = useTranslations("Forum");
  const tRoom = useTranslations("OnePlace.talk");
  const router = useRouter();
  const label = useAreaLabel();
  const locale = useLocale();
  const { markOpened } = useFrame();
  const links = useForumLinks(place);
  const [topic, setTopic] = useState(first);
  const [answers, setAnswers] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ id: string; what: "delete" | "flag" } | null>(null);
  const [card, setCard] = useState<{ href: string } | { error: true } | null>(null);
  const [failed, setFailed] = useState(false);
  const [lit, setLit] = useState(focusId);
  const [busy, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const room = place.rooms.find((r) => r.id === roomId);
  const area = label(areaKey(room?.name ?? null), areaName(room?.name ?? null));
  const canPost = !!room?.canPost;
  const topicId = first.id;

  useEffect(() => {
    markOpened(topicId);
    if (me && place.isMember) markRoomRead(roomId).then(() => window.dispatchEvent(new Event(CONVERSATIONS_CHANGED_EVENT))).catch(() => {});
  }, [topicId, roomId, me, place.isMember, markOpened, answers.length]);

  useEffect(() => {
    if (!focusId) return;
    reveal(focusId, "center");
    const off = setTimeout(() => setLit(null), 2500);
    return () => clearTimeout(off);
  }, [focusId]);

  // The report form opens under the message, which may be below the edge.
  useEffect(() => { if (asking) reveal(asking.id, "nearest"); }, [asking]);

  useEffect(() => {
    const es = new EventSource(`/api/rooms/${roomId}/sse`);
    es.addEventListener("message", (e) => {
      const { type, message } = JSON.parse(e.data) as { type: string; message?: MessageRow };
      if (!message) return;
      if (message.id === topicId) { if (type === "updated") setTopic(message); return; }
      if (message.threadParentId !== topicId) return;
      setAnswers((all) => (all.some((a) => a.id === message.id) ? all.map((a) => (a.id === message.id ? message : a)) : type === "created" ? [...all, message] : all));
    });
    es.addEventListener("close", () => es.close());
    return () => es.close();
  }, [roomId, topicId]);

  const attempt = (work: () => Promise<unknown>) => start(async () => { setFailed(false); try { await work(); } catch { setFailed(true); } });
  const react = (m: MessageRow, emoji: string) => {
    if (!me) return;
    const flip = (x: MessageRow) => (x.id === m.id ? toggled(x, emoji, me) : x);
    setTopic(flip); setAnswers((all) => all.map(flip));
    attempt(() => toggleReaction(m.id, roomId, emoji));
  };
  const save = (m: MessageRow) => (body: string, title?: string) => { setEditing(null); attempt(() => editRoomMessage(roomId, m.id, body, title)); };

  const actions = (m: MessageRow) => !m.deletedAt && editing !== m.id && (
    <div className="-ml-2.5 mt-1">
      <div className="flex flex-wrap">
        <Hearts message={m} me={me} onToggle={(e) => react(m, e)} label={m.id === topicId ? t("like") : undefined} />
        {m.id === topicId && place.kind === "project" && place.isMember && <button type="button" disabled={busy} onClick={() => start(async () => setCard(await topicToCard(topicId).catch(() => ({ error: true as const }))))} className={act}><SquareCheckBig className="h-4 w-4" aria-hidden /> {t("makeTask")}</button>}
        {me && m.authorId === me && <button type="button" onClick={() => { setAsking(null); setEditing(m.id); }} className={act}><Pencil className="h-4 w-4" aria-hidden /> {t("edit")}</button>}
        {me && m.authorId === me && <button type="button" onClick={() => setAsking({ id: m.id, what: "delete" })} className={act}><Trash2 className="h-4 w-4" aria-hidden /> {t("remove")}</button>}
        {me && m.authorId !== me && asking?.id !== m.id && <button type="button" onClick={() => setAsking({ id: m.id, what: "flag" })} className={act}><Flag className="h-4 w-4" aria-hidden /> {t("report")}</button>}
      </div>
      {asking?.id === m.id && asking.what === "delete" && (
        <p className="ml-2.5 flex flex-wrap items-center gap-1 text-[15px] text-dark-slate">{t("removeSure")}
          <button type="button" onClick={() => { setAsking(null); attempt(() => deleteRoomMessage(roomId, m.id)); }} className={`${act} !font-semibold !text-watermelon`}>{t("yesRemove")}</button>
          <button type="button" onClick={() => setAsking(null)} className={act}>{t("cancel")}</button>
        </p>
      )}
      {asking?.id === m.id && asking.what === "flag" && <div className="ml-2.5"><FlagContentButton targetType="Message" targetId={m.id} startOpen onClose={() => setAsking(null)} /></div>}
    </div>
  );
  const lines = topicLines(topic);
  const badge = (id: string) => team.includes(id) && <span className="ml-2 rounded-full bg-[var(--t)] px-2 py-0.5 text-[13px] font-semibold text-[var(--c)]">{tRoom("team")}</span>;
  // Inside the project (#1073): beside the topics where there is room, otherwise in their place.
  const beside = !!useWideAsideSlot() && links.inside;
  const Heading = !links.inside ? "h3" : beside ? "h2" : "h1";
  const box = useRef<HTMLElement>(null);
  useEffect(() => { if (beside) box.current?.focus({ preventScroll: true }); }, [beside]);
  const toRow = () => document.getElementById(`amne-${topicId}`)?.focus({ preventScroll: true });

  return (
    <section ref={box} data-topic={links.inside ? "" : undefined} tabIndex={links.inside ? -1 : undefined} aria-label={links.inside ? lines.heading || t("topic") : place.name}
      onKeyDown={beside ? (e) => { if (e.key === "Escape" && !e.defaultPrevented && !editing && !(e.target as HTMLElement).closest("[contenteditable], input, textarea")) { toRow(); router.push(links.all, { scroll: false }); } } : undefined}
      className={links.inside ? `relative flex min-h-0 flex-col outline-none ${beside ? "!overflow-hidden" : ""}` : `${BOX} flex min-h-0 flex-1 flex-col`}>
      {!links.inside ? <ForumHeader place={place} back={links.all} />
        : beside ? <Link href={links.all} scroll={false} onClick={toRow} aria-label={tRoom("close")} className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-dark-slate/80 hover:bg-[var(--t)]"><X className="h-5 w-5" aria-hidden /></Link>
        : <Link href={links.all} className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start text-[16px] font-semibold text-[var(--c)] hover:underline"><ArrowLeft className="h-5 w-5" aria-hidden />{tRoom("allTopics")}</Link>}
      <div ref={list} data-scroller tabIndex={0} role="region" aria-label={lines.heading || t("topic")} className={`min-h-0 flex-1 overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seagrass/40 ${links.inside ? "px-1 pb-4 pt-1" : "px-4 py-5 sm:px-6"}`}>
        <article id={`msg-${topicId}`}>
          <div className={`flex items-center gap-3 ${beside ? "pr-12" : ""}`}>
            <Face name={topic.author.name} image={topic.author.image} size={44} />
            <p className={`text-base ${muted}`} suppressHydrationWarning><b className="block font-semibold text-dark-slate">{topic.author.name ?? "?"}{badge(topic.authorId)}{topic.isAi && <span className={`font-normal ${muted}`}>, {t("helper")}</span>}</b>{whenLabel(topic.createdAt, locale)} · {area}</p>
          </div>
          {editing === topicId ? <EditMessage message={topic} onSave={save(topic)} onCancel={() => setEditing(null)} /> : (
            <>
              {topic.title && !topic.deletedAt
                ? <Heading className={`${DISPLAY} mt-4 text-balance break-words text-[26px] ${links.inside ? "font-semibold" : "font-extrabold"} leading-[1.15] tracking-tight text-dark-slate sm:text-[30px]`}>{topic.title}</Heading>
                : <Heading className="sr-only">{lines.heading || t("topic")}</Heading>}
              <MessageBody message={topic} className="mt-3 max-w-[68ch]" />
            </>
          )}
          {actions(topic)}
        </article>
        <h4 className="mt-5 border-t border-[#E6ECE8] pt-5 text-base font-semibold text-dark-slate">{answers.length > 0 ? t("answers", { count: answers.filter((a) => !a.deletedAt).length }) : canPost && topic.authorId !== me ? t("noAnswersFirst") : t("noAnswers")}</h4>
        <ol className="mt-4 space-y-5">
          {answers.map((a) => (
            <li key={a.id} id={`msg-${a.id}`} className={`flex gap-3 rounded-2xl transition-shadow ${lit === a.id ? "ring-2 ring-seagrass ring-offset-4" : ""}`}>
              <Face name={a.author.name} image={a.author.image} />
              <div className={`min-w-0 flex-1 ${a.isAi ? "rounded-2xl border border-[#F2C9C1] bg-[#FFF6F4] px-4 py-3" : ""}`}>
                <p className={`text-[15px] ${muted}`} suppressHydrationWarning><b className="mr-1.5 font-semibold text-dark-slate">{a.author.name ?? "?"}{badge(a.authorId)}</b>{a.isAi && `${t("helper")} · `}{whenLabel(a.createdAt, locale)}</p>
                {editing === a.id ? <EditMessage message={a} onSave={save(a)} onCancel={() => setEditing(null)} /> : <MessageBody message={a} className="mt-0.5 max-w-[68ch]" />}
                {actions(a)}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div role="status">
        {card && <p className="mx-4 mb-2 rounded-2xl bg-[#EEF4F0] px-4 py-2.5 text-base text-dark-slate sm:mx-6">{"href" in card ? <>{t("taskMade")} <Link href={card.href} className="font-semibold text-seagrass underline">{t("openTask")}</Link></> : t("failed")}</p>}
        {failed && <p className="mx-4 mb-2 rounded-2xl bg-[#FFF0ED] px-4 py-2.5 text-base font-semibold text-dark-slate sm:mx-6">{t("failed")}</p>}
      </div>
      {canPost && !topic.deletedAt ? (
        <div className={links.inside ? "shrink-0 px-1 pt-2" : "shrink-0 p-3 pt-1 sm:px-6 sm:pb-5"}>
          <MessageComposer textOnly={!place.isMember} roomId={roomId} threadParentId={topicId} mentionables={mentionables} projectId={place.projectId} organisationId={place.organisationId}
            placeholder={topic.authorId === me ? t("writeMore") : t("answerTo", { name: topic.author.name?.split(" ")[0] ?? "" })}
            onSent={(m) => { setAnswers((all) => (all.some((a) => a.id === m.id) ? all : [...all, m])); requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight)); }} />
        </div>
      ) : !canPost && <WhyNotWrite place={place} me={me} room={area} />}
    </section>
  );
}
