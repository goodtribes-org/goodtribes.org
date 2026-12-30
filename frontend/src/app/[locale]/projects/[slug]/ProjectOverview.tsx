import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { isAgentEmail } from "@/lib/aiAgents";
import { prisma } from "@/lib/prisma";
import { Faces } from "./arbetsyta/ProjectMap";
import NowLine from "./NowLine";
import { ASIDE_HEADING } from "./pageStyle";

// The right column when the page itself has nothing for it (#1073): what I can
// do, who we are, what comes next and what was done last. Only what anyone who
// may see the project can already read on its open pages.
export default async function ProjectOverview({ project, userId }: { project: { id: string; slug: string }; userId: string | null }) {
  const base = `/projects/${project.slug}`;
  const [t, locale, members, events, done] = await Promise.all([
    getTranslations("OnePlace"),
    getLocale(),
    prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" } }, orderBy: { joinedAt: "asc" }, select: { user: { select: { id: true, name: true, image: true, email: true } } } }),
    prisma.calendarEvent.findMany({ where: { projectSlug: project.slug, startsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" }, take: 3, select: { id: true, title: true, startsAt: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: project.slug, column: "DONE" }, orderBy: { updatedAt: "desc" }, take: 4, select: { id: true, title: true, assignee: { select: { id: true, name: true, image: true } } } }),
  ]);
  const people = members.map((m) => m.user).filter((u) => !isAgentEmail(u.email)).map(({ id, name, image }) => ({ id, name, image }));
  const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Stockholm" });
  const row = "flex min-h-11 items-center gap-3 rounded-xl py-1 text-base leading-snug text-dark-slate hover:underline";
  const more = "inline-flex min-h-11 items-center text-base font-semibold text-dark-slate underline underline-offset-4";
  return (
    <div data-aside-flow className="[&>section]:mb-6">
      <div className="mb-6"><NowLine slug={project.slug} userId={userId} small /></div>
      {people.length > 0 && (
        <section>
          <h3 className={ASIDE_HEADING}>{t("who")}</h3>
          <div className="mt-2 flex items-center gap-3"><Faces who={people.slice(0, 6)} size={40} /><Link href={`${base}/teamet`} className={more}>{t("whoAll", { count: people.length })}</Link></div>
        </section>
      )}
      <section>
        <h3 className={ASIDE_HEADING}>{t("coming")}</h3>
        {events.length === 0 ? <p className="mt-1 text-base text-dark-slate/75">{t("comingNone")}</p> : (
          <ul className="mt-1">{events.map((e) => <li key={e.id}><Link href={`${base}/calendar`} className={row}><span className="w-14 shrink-0 font-semibold">{day(e.startsAt)}</span><span className="min-w-0">{e.title}</span></Link></li>)}</ul>
        )}
      </section>
      {done.length > 0 && (
        <section>
          <h3 className={ASIDE_HEADING}>{t("done")}</h3>
          <ul className="mt-1">{done.map((c) => <li key={c.id}><Link href={`${base}/tasks?card=${c.id}`} className={row}><span className="min-w-0 flex-1">{c.title}</span>{c.assignee && <Faces who={[c.assignee]} />}</Link></li>)}</ul>
        </section>
      )}
    </div>
  );
}
