import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { CARD, H2, H3, LINK, QUIET, TEXT } from "../pageStyle";

const START = 280;

/** What there is to tell: the latest news and what is planned next. */
export async function loadNews(projectId: string, slug: string) {
  const [post, count, events] = await Promise.all([
    prisma.blogPost.findFirst({ where: { projectSlug: slug }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, body: true, status: true, createdAt: true } }),
    prisma.blogPost.count({ where: { projectSlug: slug } }),
    prisma.calendarEvent.findMany({ where: { projectSlug: slug, startsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" }, take: 3, select: { id: true, title: true, startsAt: true } }),
  ]);
  return { post, count, events };
}

export default async function NewsSection({ slug, locale, news: { post, count, events }, canWrite }: { slug: string; locale: string; news: Awaited<ReturnType<typeof loadNews>>; canWrite: boolean }) {
  const [t, tUpdates] = await Promise.all([getTranslations("ProjectPage"), getTranslations("ProjectUpdates")]);
  const lang = locale === "sv" ? "sv-SE" : "en-GB";
  return (
    <section id="nytt" className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className={H2}>{t("newsHeading")}</h2>
        {canWrite && <Link href={`/projects/${slug}/updates/new`} className={QUIET}>{t("writeNews")}</Link>}
      </div>
      {post ? (
        <>
          <p className="m-0 mt-4 flex flex-wrap items-center gap-2 text-[15px] text-dark-slate/80">
            {post.createdAt.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" })}
            {post.status && <ProjectUpdateStatusBadge status={post.status} label={tUpdates(`status_${post.status}`)} />}
          </p>
          {post.title && <h3 className={`${H3} mt-1 [overflow-wrap:anywhere]`}>{post.title}</h3>}
          <p className={`${TEXT} mt-2 [overflow-wrap:anywhere]`}>{post.body.length > START ? `${post.body.slice(0, START).replace(/\s+\S*$/, "")} …` : post.body}</p>
          <div className="mt-2 flex flex-wrap gap-x-6">
            <Link href={`/projects/${slug}/uppdateringar/${post.id}`} className={LINK}>{t("readMore")} <ArrowRight aria-hidden className="h-4 w-4" /></Link>
            {count > 1 && <Link href={`/projects/${slug}/uppdateringar`} className={LINK}>{t("allNews")}</Link>}
          </div>
        </>
      ) : canWrite && <p className={`${TEXT} mt-3`}>{t("noNews")}</p>}
      {events.length > 0 && (
        <>
          <h3 className={`${H3} mt-6`}>{t("upcoming")}</h3>
          <ul className="m-0 mt-2 list-none space-y-2 p-0">
            {events.map((e) => (
              <li key={e.id} className="flex items-baseline gap-4 text-[17px] text-dark-slate">
                <strong className="w-16 shrink-0">{e.startsAt.toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "Europe/Stockholm" })}</strong>
                <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">{e.title}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
