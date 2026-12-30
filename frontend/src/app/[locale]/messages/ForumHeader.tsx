"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import LoginLink from "./LoginLink";
import { ArrowLeft, Globe, Lock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { ForumPlace } from "@/lib/forum";
import { areaKey, loginToWrite } from "@/lib/forumRules";
import { DISPLAY } from "../projects/[slug]/pageStyle";
import { useForumLinks, useFrame } from "./ConversationsFrame";
import { backButton, Faces, headRow, Mark, muted, quiet } from "./style";

// Whose forum it is and who can read it. `back`: the topics, or on a phone the list of forums.
export default function ForumHeader({ place, back }: { place: ForumPlace; back: string | null }) {
  const t = useTranslations("Forum");
  const { setGuest } = useFrame();
  const { inside } = useForumLinks(place);
  // Someone who isn't in the project came by a link: show it in their list too.
  useEffect(() => {
    if (!place.isMember) setGuest({ kind: place.kind, slug: place.slug, name: place.name, image: place.image, color: place.color, latest: t("visiting"), rooms: place.rooms.map((r) => ({ id: r.id, unread: 0, readAt: null })) });
    return () => setGuest(null);
  }, [place, setGuest, t]);
  const home = place.kind === "org" ? `/org/${place.slug}` : place.isMember ? `/projects/${place.slug}/arbetsyta` : `/projects/${place.slug}`;
  const reach = place.open ? t("allCanRead") : place.kind === "org" ? t("orgCanRead") : t("teamCanRead");
  return (
    <header className={headRow}>
      {(back || !inside) && <Link href={back ?? "/messages"} aria-label={back ? t("backToTopics") : t("backToForums")} className={`${backButton} ${back ? "" : "md:hidden"}`}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>}
      {!inside && <Mark name={place.name} image={place.image} color={place.color} />}
      <div className="min-w-0 flex-1">
        <h2 className={`${DISPLAY} truncate text-xl font-bold leading-tight text-dark-slate`}>{inside ? t("tabForum") : place.name}</h2>
        <p className={`flex items-center gap-1.5 text-[15px] ${muted}`}>{place.open ? <Globe className="h-4 w-4 shrink-0" aria-hidden /> : <Lock className="h-4 w-4 shrink-0" aria-hidden />} <span className="truncate">{reach}</span></p>
      </div>
      <span className="hidden lg:block"><Faces people={place.people} /></span>
      {!inside && <Link href={home} className={`${quiet} shrink-0 max-sm:!hidden`}>{place.kind === "org" ? t("toOrg") : place.isMember ? t("toWorkspace") : t("toProject")}</Link>}
    </header>
  );
}

/** Said where the writing field would be, to someone who can't write here. */
export function WhyNotWrite({ place, me, room }: { place: ForumPlace; me: string | null; room?: string }) {
  const t = useTranslations("Forum");
  const tRoom = useTranslations("OnePlace.talk");
  const { inside } = useForumLinks(place);
  // In the project (#1073) anyone logged in writes in the general room; the other rooms are the team's.
  if (inside && !place.isMember) {
    const open = place.rooms.some((r) => areaKey(r.name) === "general");
    const [text, href, label] = !me ? [tRoom("loginFirst"), loginToWrite(place.slug), tRoom("loginWrite")]
      : open && place.rooms.some((r) => r.canPost) ? [tRoom("teamWrites"), `/projects/${place.slug}/samtal?nytt=1`, tRoom("writeInstead")]
      : [tRoom("teamWrites"), `/projects/${place.slug}/faq`, tRoom("askInstead")];
    return <p className="m-0 shrink-0 py-3 text-[16px] text-dark-slate/85">{text} <Link href={href} className="font-semibold text-[var(--c)] underline underline-offset-4">{label}</Link></p>;
  }
  const link = "font-semibold text-seagrass underline";
  return (
    <p className={`mx-4 my-3 shrink-0 rounded-2xl bg-[#EEF4F0] px-4 py-3 text-base text-dark-slate sm:mx-6`}>
      {!me ? <><LoginLink className={link} /> {t("loginToWrite")}</>
        : place.isMember ? t("leadsWrite", { area: room ?? "" })
        : <>{t("joinToWrite")} <Link href={`/projects/${place.slug}`} className={link}>{t("joinLink", { name: place.name })}</Link></>}
    </p>
  );
}

export function useAreaLabel() {
  const t = useTranslations("Forum");
  return (key: "general" | "ideas" | "decisions" | null, name: string) => (key ? t(`area.${key}`) : name);
}
