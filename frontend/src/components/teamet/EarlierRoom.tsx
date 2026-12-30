import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { archiveProject } from "@/app/[locale]/projects/[slug]/(workspace)/alumni/actions";
import { Link } from "@/i18n/navigation";
import { LINKED, Part, ROOM, RoomTop, SUMMARY } from "@/components/ekonomi/parts";
import { MAIN } from "@/components/resan/styles";
import SideRows from "@/components/workspace/SideRows";
import { isAiEnabled } from "@/lib/anthropic";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { loadTeamRoom } from "@/lib/teamRoom";
import { MakeReport } from "./buttons";
import Face from "./Face";
import PersonBody from "./PersonBody";

// Tidigare medlemmar in one place (#1073): whoever worked here and has left,
// and what came of a project that is finished. A lead finishes it here.
export default async function EarlierRoom({ slug }: { slug: string }) {
  const [t, session] = await Promise.all([getTranslations("OnePlace.people"), auth()]);
  const me = session?.user?.id ?? null;
  const d = await loadTeamRoom(slug, me);
  if (!d) notFound();
  const [report, leads] = await Promise.all([prisma.projectMaturity.findUnique({ where: { projectSlug: slug }, select: { finalReport: true } }), me ? hasProjectRole(d.project.id, me, PROJECT_LEAD_ROLES) : false]);
  const over = !!d.project.archivedAt;
  const rows = d.earlier.map((u) => {
    const w = d.work(u.id), name = u.name ?? t("someone");
    return { id: u.id, title: u.id === me ? t("you", { name }) : name, text: t("doneCount", { count: w.done }), image: <Face name={name} image={u.image} />, body: <PersonBody slug={slug} person={u} line={t("wasHere")} work={w} me={u.id === me} write={d.member && u.id !== me} role={false} /> };
  });
  async function finish() {
    "use server";
    await archiveProject(slug);
  }
  return (
    <div data-earlier className={ROOM}>
      <RoomTop title={t("earlier")} lead={t("earlierLead")} />
      {over && <p className="m-0 mt-5 text-[17px]"><b>{t("isOver")}</b> <Link href="/hall-of-impact" className={LINKED}>{t("results")}</Link></p>}
      <div className="mt-6"><SideRows groups={[{ rows, empty: t("earlierNone") }]} /></div>
      <p className="m-0 mt-4 text-[17px]"><Link href={`/projects/${slug}/teamet`} className={LINKED}>{t("teamNow")}</Link></p>
      {report?.finalReport && <Part title={t("report")}><div className="mt-2 max-w-[66ch] whitespace-pre-line break-words text-[17px] leading-relaxed">{report.finalReport.replace(/^#+\s*/gm, "").replace(/\*\*/g, "")}</div></Part>}
      {over && leads && !report?.finalReport && isAiEnabled() && <Part title={t("report")} lead={t("reportLead")}><MakeReport slug={slug} /></Part>}
      {!over && leads && (
        <details className="mt-9 border-t border-dark-slate/15 pt-4">
          <summary className={SUMMARY}>{t("finish")}</summary>
          <p className="m-0 mt-1 max-w-[62ch] text-[17px] leading-relaxed">{t("finishText")}</p>
          <form action={finish} className="mt-4"><button type="submit" className={MAIN}>{t("finishYes")}</button></form>
        </details>
      )}
    </div>
  );
}
