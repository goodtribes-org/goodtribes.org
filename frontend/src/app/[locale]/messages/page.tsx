import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { getForumList, getForumPlace } from "@/lib/forum";
import { BOX, DISPLAY } from "../projects/[slug]/pageStyle";
import ForumPage from "./ForumPage";
import { muted } from "./style";

// The forum comes first: the one asked for, or the one with the newest
// message. `nytt` opens the form for a new topic, `visa` shows more topics.
export default async function MessagesIndexPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, session, t] = await Promise.all([searchParams, auth(), getTranslations("Forum")]);
  const userId = session?.user?.id ?? null;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const asked = one("project") ? { project: one("project")! } : one("org") ? { org: one("org")! } : null;

  if (asked || (one("section") !== "chat" && userId)) {
    const first = asked ? null : (await getForumList(userId!))[0];
    const by = asked ?? (first ? (first.kind === "project" ? { project: first.slug } : { org: first.slug }) : null);
    const place = by ? await getForumPlace(by, userId) : null;
    if (asked && !place) notFound();
    if (place) return <ForumPage place={place} userId={userId} roomId={null} writing={one("nytt") !== null} show={Number(one("visa")) || 0} />;
  }
  return (
    <div className={`${BOX} flex flex-1 flex-col items-center justify-center p-8 text-center`}>
      <p className={`${DISPLAY} text-2xl font-bold text-dark-slate`}>{one("section") === "chat" ? t("who") : t("emptyTitle")}</p>
      <p className={`mt-1 max-w-sm text-base ${muted}`}>{one("section") === "chat" ? t("emptyPrivate") : t("emptyForum")}</p>
    </div>
  );
}
