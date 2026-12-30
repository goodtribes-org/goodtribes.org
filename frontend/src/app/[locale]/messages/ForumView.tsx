"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Heart, MessageCircle, Paperclip, PenLine } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { LEAD, TITLE } from "@/components/resan/styles";
import { MAIN } from "@/components/uppgifter/TaskRoomBar";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import { CONVERSATIONS_CHANGED_EVENT } from "@/components/ConversationsPanel";
import type { MentionItem } from "@/components/mentionSuggestion";
import { useUserEvents } from "@/components/UserEventsProvider";
import type { ForumPlace, TopicRow } from "@/lib/forum";
import { areaKey, areaName, isNewTopic, loginToWrite, topicLines } from "@/lib/forumRules";
import { BOX, DISPLAY } from "../projects/[slug]/pageStyle";
import { markRoomRead } from "./actions";
import { useForumLinks, useFrame } from "./ConversationsFrame";
import ForumHeader, { useAreaLabel, WhyNotWrite } from "./ForumHeader";
import NewTopic from "./NewTopic";
import { Face, Faces, muted, primary, quiet } from "./style";
import { whenLabel } from "./when";

type Props = {
  place: ForumPlace;
  topics: TopicRow[];
  nextShow: number | null;
  roomId: string | null;
  me: string | null;
  startWriting: boolean;
  earlier?: number;
  mentionables: MentionItem[];
};

export default function ForumView({ place, topics, nextShow, roomId, me, startWriting, earlier = 0, mentionables }: Props) {
  const t = useTranslations("Forum");
  const label = useAreaLabel();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const tRoom = useTranslations("OnePlace.talk");
  const { readAt, opened } = useFrame();
  const events = useUserEvents();
  const writable = place.rooms.filter((r) => r.canPost);
  const [writing, setWriting] = useState(startWriting && writable.length > 0);
  // A link to write here (?nytt=1) also works when the topics are already open.
  const canWrite = writable.length > 0;
  useEffect(() => { if (startWriting && canWrite) setWriting(true); }, [startWriting, canWrite]);
  const links = useForumLinks(place);
  const base = links.all;
  const here = roomId ? links.room(roomId) : base;

  // Coming here is reading it. What was new keeps its dot: the frame
  // remembers when you last read, from before this visit.
  const roomKey = (roomId ? [roomId] : place.rooms.map((r) => r.id)).join(",");
  const newest = topics[0]?.lastAt ?? "";
  useEffect(() => {
    if (!me || !place.isMember) return;
    Promise.all(roomKey.split(",").map((id) => markRoomRead(id))).then(() => window.dispatchEvent(new Event(CONVERSATIONS_CHANGED_EVENT))).catch(() => {});
  }, [me, place.isMember, roomKey, newest]);

  useEffect(() => {
    if (!events) return;
    const onMessage = (e: Event) => {
      const id = (() => { try { return JSON.parse((e as MessageEvent).data).roomId as string; } catch { return ""; } })();
      if (roomKey.split(",").includes(id)) router.refresh();
    };
    events.addEventListener("room-message", onMessage);
    return () => events.removeEventListener("room-message", onMessage);
  }, [events, roomKey, router]);

  const stop = () => { setWriting(false); if (startWriting) router.replace(here); };
  const pill = (on: boolean) => `inline-flex min-h-10 items-center rounded-full px-4 text-[15px] font-semibold ${on ? "bg-dark-slate text-white" : "bg-[#EEF4F0] text-dark-slate hover:bg-[#E0EBE4]"}`;
  const none = topics.length === 0;
  const inside = links.inside;
  // Inside the project (#1073) the topic opens beside the list, so the page stays where it is.
  const beside = !!useWideAsideSlot() && inside;
  const openId = inside ? params.get("m") : null;
  const tab = (on: boolean) => `inline-flex min-h-11 items-center border-b-[3px] text-[16px] font-semibold ${on ? "border-[var(--c)] text-[var(--c)]" : "border-transparent text-dark-slate/80 hover:text-dark-slate"}`;

  return (
    <section aria-label={place.name} className={inside ? "pt-3 sm:px-2 sm:pt-5" : `${BOX} flex min-h-0 flex-1 flex-col`}>
      {inside ? (
        <header className="mb-5 flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 flex-[1_1_320px]">
            <h1 className={TITLE}>{tRoom("title")}</h1>
            <p className={LEAD}>{tRoom(place.open ? "introOpen" : "introTeam")}</p>
            {writable.length === 0 && me && <WhyNotWrite place={place} me={me} />}
          </div>
          {writable.length > 0 && !writing && <button type="button" onClick={() => setWriting(true)} className={MAIN}><PenLine className="h-5 w-5" aria-hidden />{t("writeToAll")}</button>}
          {!me && <Link href={loginToWrite(place.slug)} className={MAIN}><PenLine className="h-5 w-5" aria-hidden />{tRoom("loginWrite")}</Link>}
        </header>
      ) : <ForumHeader place={place} back={null} />}
      <div className={inside ? "" : "min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"}>
        {writing ? (
          <NewTopic place={place} rooms={writable} roomId={roomId} mentionables={mentionables} onCancel={stop} onSent={() => setWriting(false)} />
        ) : !inside && writable.length > 0 && !(none && !roomId) ? (
          <button type="button" onClick={() => setWriting(true)} className={`flex min-h-14 w-full items-center gap-3 rounded-[20px] border border-[#8FA399] px-4 text-left text-[17px] hover:border-seagrass ${muted}`}>
            <PenLine className="h-5 w-5 shrink-0 text-seagrass" aria-hidden /> {t("writeToAll")}
          </button>
        ) : null}

        {none && !roomId && !writing ? (
          <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
            <Faces people={place.people} size={64} />
            <p className={`${DISPLAY} mt-5 text-balance text-2xl font-bold text-dark-slate`}>{writable.length > 0 && place.isMember ? t("emptyAsk") : t("nothingYet")}</p>
            {writable.length > 0 && <p className={`mt-1 max-w-sm text-base ${muted}`}>{place.isMember ? t("emptyHint") : tRoom("guestHint")}</p>}
            {writable.length > 0 && !inside && <button type="button" onClick={() => setWriting(true)} className={`${primary} mt-4`}>{t("writeFirst")}</button>}
          </div>
        ) : (!none || roomId) && (
          <>
            {place.rooms.length > 1 && (
              <nav aria-label={t("showLabel")} className={inside ? "mt-2 flex flex-wrap gap-x-6 border-b border-dark-slate/15" : "mt-4 flex flex-wrap gap-2"}>
                <Link href={links.everything} aria-current={!roomId ? "true" : undefined} className={(inside ? tab : pill)(!roomId)}>{t("all")}</Link>
                {place.rooms.map((r) => <Link key={r.id} href={links.room(r.id)} aria-current={roomId === r.id ? "true" : undefined} className={(inside ? tab : pill)(roomId === r.id)}>{label(areaKey(r.name), areaName(r.name))}</Link>)}
              </nav>
            )}
            {none && <p className={`mt-6 text-base ${muted}`}>{t("nothingHere")}</p>}
            <ul className={none && inside ? "" : inside ? `divide-y divide-dark-slate/15 border-b border-dark-slate/15 ${place.rooms.length > 1 ? "" : "border-t"}` : "mt-2 divide-y divide-[#E6ECE8]"}>
              {topics.map((x) => {
                const { heading, rest } = topicLines(x);
                return (
                  <li key={x.id}>
                    <Link id={inside ? `amne-${x.id}` : undefined} href={links.topic(x.roomId, x.id)} scroll={!beside} aria-current={openId === x.id ? "true" : undefined} className={`group flex w-full items-start gap-3 py-4 text-left sm:gap-4 ${inside ? `px-1 sm:px-2 ${openId === x.id ? "bg-[var(--t)]" : ""}` : ""}`}>
                      <Face name={x.author.name} image={x.author.image} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className={`${DISPLAY} block text-balance break-words text-[19px] font-bold leading-snug text-dark-slate group-hover:underline`}>
                          {isNewTopic(x, readAt[x.roomId] ?? undefined, opened[x.id], me) && place.isMember && <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-seagrass align-middle"><span className="sr-only">{t("new")}: </span></span>}
                          {x.deleted ? t("deleted") : heading || t("aFile")}
                        </span>
                        {rest && <span className={`mt-0.5 line-clamp-1 text-base ${muted}`}>{rest}</span>}
                        <span className={`mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] ${muted}`}>
                          <span suppressHydrationWarning>{x.author.name ?? "?"}, {whenLabel(x.createdAt, locale)}</span>
                          {x.answers > 0 ? <span className="flex items-center gap-1.5"><MessageCircle className="h-4 w-4" aria-hidden /> {t("answers", { count: x.answers })}</span> : <span className="rounded-full bg-[#FFE5CC] px-2.5 py-0.5 font-semibold text-dark-slate">{t("waiting")}</span>}
                          {x.hearts > 0 && <span className="flex items-center gap-1.5"><Heart className="h-4 w-4 text-watermelon" aria-hidden /> {x.hearts}<span className="sr-only"> {t("likeIt")}</span></span>}
                          {x.hasFiles && <span className="flex items-center gap-1.5"><Paperclip className="h-4 w-4" aria-hidden /> {t("aFile")}</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {nextShow && <Link href={`${here}${here.includes("?") ? "&" : "?"}visa=${nextShow}`} scroll={false} className={`${quiet} my-3`}>{t("showMore")}</Link>}
          </>
        )}
      </div>
      {inside && !roomId && earlier > 0 && <p className="m-0 mt-6"><Link href={`/projects/${place.slug}/kommentarer`} className="inline-flex min-h-11 items-center text-[16px] font-semibold text-[var(--c)] underline underline-offset-4">{tRoom("earlier", { count: earlier })}</Link></p>}
      {!inside && writable.length === 0 && <WhyNotWrite place={place} me={me} />}
    </section>
  );
}
