import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, Lock } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { canSeeInterviewNotes } from "@/lib/interviewAccess";
import { interviewCount } from "@/lib/interviews";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { DISPLAY } from "../../pageStyle";

// Underlag (#1073): what the team has written about its idea, in one list, so
// nobody has to remember in which phase it was made. When it changed and who
// looks after it; the documents themselves are where they always were.
type Props = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "OnePlace.groundwork" })]);
  return project ? { title: `${t("title")} – ${project.title}` } : {};
}

export default async function GroundworkPage({ params }: Props) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, project, t, locale] = await Promise.all([auth(), prisma.project.findUnique({ where: { slug }, select: { id: true } }), getTranslations("OnePlace.groundwork"), getLocale()]);
  if (!project) notFound();
  const at = { where: { projectSlug: slug }, select: { updatedAt: true } } as const;
  const [canvas, value, impact, scan, inside, reviews] = await Promise.all([
    prisma.leanCanvas.findUnique(at),
    prisma.valueProposition.findUnique(at),
    prisma.impactModel.findUnique(at),
    prisma.marketScanEntry.findFirst({ where: { projectSlug: slug }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    canSeeInterviewNotes(project.id, session?.user?.id),
    prisma.pageReview.findMany({ where: { projectId: project.id, target: { in: ["leanCanvas", "impactModel"] } }, select: { target: true, owner: { select: { name: true } } } }),
  ]);
  const interviews = inside ? await interviewCount(project.id, slug) : null;
  const owner = (target: string) => reviews.find((r) => r.target === target)?.owner?.name ?? null;
  const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const state = (d: Date | null | undefined, who: string | null = null) => (d ? (who ? t("changedOwner", { date: day(d), name: who }) : t("changed", { date: day(d) })) : t("empty"));
  const rows = [
    { key: "canvas", path: "lean-canvas", note: state(canvas?.updatedAt, owner("leanCanvas")) },
    { key: "customer", path: "customer-model", note: state(canvas?.updatedAt, owner("leanCanvas")) },
    { key: "value", path: "value-proposition", note: state(value?.updatedAt) },
    { key: "impact", path: "impact-model", note: state(impact?.updatedAt, owner("impactModel")) },
    { key: "scan", path: "market-scan", note: state(scan?.createdAt) },
    // Closed to others: said plainly, without how many there are.
    { key: "interviews", path: "interviews", note: interviews === null ? t("teamOnly") : t("interviews", { count: interviews }), closed: interviews === null },
  ] as const;
  return (
    <div className="mx-auto max-w-[760px] pb-4 pt-3">
      <h1 className={`${DISPLAY} text-[30px] font-semibold leading-tight tracking-[-.01em] text-dark-slate`}>{t("title")}</h1>
      <p className="mt-2 text-[17px] leading-relaxed text-dark-slate/80">{t("intro")}</p>
      <ul className="mt-5 divide-y divide-dark-slate/10">
        {rows.map((r) => {
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold text-dark-slate">{t(`doc.${r.key}`)}</span>
                <span className="block text-base leading-snug text-dark-slate/80">{t(`what.${r.key}`)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[15px] text-dark-slate/70">{"closed" in r && r.closed && <Lock className="h-4 w-4 shrink-0" aria-hidden />}{r.note}</span>
              </span>
              {!("closed" in r && r.closed) && <ChevronRight className="h-5 w-5 shrink-0 text-dark-slate/60" aria-hidden />}
            </>
          );
          return <li key={r.key}>{"closed" in r && r.closed ? <div className="flex items-center gap-4 px-3 py-4">{body}</div> : <Link href={`/projects/${slug}/${r.path}`} className="-mx-1 flex items-center gap-4 rounded-2xl px-4 py-4 hover:bg-[#EEF4F0]">{body}</Link>}</li>;
        })}
      </ul>
    </div>
  );
}
