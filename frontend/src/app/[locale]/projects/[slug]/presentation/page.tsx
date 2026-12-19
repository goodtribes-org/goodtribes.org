import type { Metadata } from "next";
import { skillName } from "@/lib/skillNames";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isRealMember, isSiteAdmin } from "@/lib/authz";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";
import { APP_URL } from "@/lib/metadata";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import { getVerifiedImpactReports, groupReportsByKind } from "@/lib/impactReports";
import { PROJECT_PHASE_LABEL } from "@/lib/projectPhase";
import { buildSlides } from "@/lib/projectPresentation";
import PresentationView from "./PresentationView";

// "Visa som presentation" (#467): the project's public content as slides.
// Same visibility as the project page — drafts are gated here and in
// generateMetadata (Next renders them in parallel), hidden projects only
// for their members and site admins.

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  return { title: project?.title, robots: { index: false } };
}

export default async function PresentationPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, title: true, summary: true, description: true, phase: true, hiddenAt: true,
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
      leanCanvas: { select: { purpose: true, problem: true, jobsToBeDone: true, customerSegments: true, solution: true, uniqueValueProposition: true, impact: true } },
      impactModel: { select: { issue: true, participants: true, activities: true, shortTermOutcomes: true, mediumTermOutcomes: true, longTermOutcomes: true } },
      neededSkills: { select: { skill: { select: { name: true } } }, orderBy: { addedAt: "asc" } },
    },
  });
  if (!project) notFound();
  const userId = (await auth())?.user?.id ?? null;
  if (project.hiddenAt && !(userId && ((await isRealMember(project.id, userId)) || (await isSiteAdmin(userId))))) notFound();

  const [reports, firstTasks, t] = await Promise.all([
    getVerifiedImpactReports(project.id),
    getOpenFirstTasks(slug, null),
    getTranslations({ locale, namespace: "ProjectPresentation" }),
  ]);
  const content = resolveProjectContent(project, project.translations, locale as Locale);
  const { delivered } = groupReportsByKind(reports);

  const slides = buildSlides(
    {
      title: content.title,
      summary: content.summary,
      description: content.description,
      phaseKicker: t("phase", { phase: PROJECT_PHASE_LABEL[project.phase] ?? project.phase }),
      canvas: project.leanCanvas,
      impactModel: project.impactModel,
      delivered: delivered.map((r) => ({
        value: `${r.valueQualifier !== "EXACT" ? `${t(`qualifier.${r.valueQualifier}`)} ` : ""}${r.metricValue.toLocaleString(locale)}${r.metricUnit ? ` ${r.metricUnit}` : ""}`,
        text: r.metricDescription,
        cumulative: r.isCumulative,
      })),
      skills: project.neededSkills.map((s) => skillName(s.skill.name, locale)),
      firstTasks: firstTasks.map((f) => f.title),
      url: `${APP_URL.replace(/^https?:\/\//, "")}/${locale}/projects/${slug}`,
    },
    {
      why: t("why"),
      whoFor: t("whoFor"),
      solution: t("solution"),
      impactModel: t("impactModel"),
      impactChain: { issue: t("chain.issue"), activities: t("chain.activities"), shortTerm: t("chain.shortTerm"), longTerm: t("chain.longTerm"), impact: t("chain.impact") },
      verified: t("verified"),
      verifiedTitle: t("verifiedTitle"),
      cumulative: t("cumulative"),
      join: t("join"),
      joinTitle: t("joinTitle"),
      skills: t("skills"),
      firstTasks: t("firstTasks"),
    },
  );

  return <PresentationView slides={slides} backHref={`/${locale}/projects/${slug}`} />;
}
