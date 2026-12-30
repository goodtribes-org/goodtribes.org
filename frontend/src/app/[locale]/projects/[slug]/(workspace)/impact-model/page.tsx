export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import DocTop from "@/components/dokument/DocTop";
import { getImpactModelHistory } from "./actions";
import { IMPACT_MODEL_BLOCKS } from "./fields";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isFeatureEnabled, isOnePlace } from "@/lib/featureFlags";
import { getCanvasAiContext } from "@/lib/canvasAi";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import ImpactModelChain from "./ImpactModelChain";
import ImpactModelAiBar from "./ImpactModelAiBar";
import ImpactModelHistory from "./ImpactModelHistory";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import SectionIntro from "@/components/help/SectionIntro";
import PageReviewRow from "@/components/PageReviewRow";
import { loadPageReview } from "@/lib/pageReviews";
import DocumentProposals from "@/components/DocumentProposals";
import DocumentComments from "@/components/DocumentComments";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  return { title: `${project.title} — Impactmodell` };
}

export default async function ImpactModelPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tCanvas] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ImpactModelPage" }),
    getTranslations({ locale, namespace: "LeanCanvasPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      impactModel: true,
      leanCanvas: { select: { impact: true, problem: true } },
    },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;
  // Sidor som hålls aktuella (#487): real members only.
  const review = session?.user?.id && (await isRealMember(project.id, session.user.id))
    ? await loadPageReview(project.id, { kind: "impactModel" }, project.impactModel?.updatedAt ?? null)
    : null;
  // vet/antar, suggestions and the AI button ship behind ai-project-start.
  const aiOn = await isFeatureEnabled("ai-project-start", session?.user?.id);
  const [ai, canvasAi] = aiOn
    ? await Promise.all([getCanvasAiContext(project.id, "impactModel"), getCanvasAiContext(project.id, "leanCanvas")])
    : [null, null];
  const tDocs = (await isOnePlace(session?.user?.id)) ? await getTranslations({ locale, namespace: "OnePlace.docs" }) : null;

  return (
    <div data-doc data-plain>
      {tDocs ? (
        <DocTop slug={slug} entity="impactModel" title={t("pageHeading")} lead={tDocs("lead.impact")} review={review} hideAgents={!!ai}
          history={{ load: getImpactModelHistory.bind(null, slug), fields: IMPACT_MODEL_BLOCKS.map((b) => ({ key: b.field, label: t(`field${b.translationKey}` as Parameters<typeof t>[0]) })) }} />
      ) : (
        <>
          <WorkspacePageHeader title={t("pageHeading")} help={t("helpText")} action={<ImpactModelHistory projectSlug={slug} />} />
          <SectionIntro introKey="impactModelPage" />
          {review && session?.user?.id && <PageReviewRow slug={slug} review={review} userId={session.user.id} isLead={canEdit} className="mb-4" />}

          <DocumentProposals slug={slug} entity="impactModel" hideAgents={!!ai} />
        </>
      )}
      {ai?.aiAvailable && <ImpactModelAiBar projectSlug={slug} stepKey={ai.stepKey} mode={ai.mode} canEdit={canEdit} />}
      <CanvasIterateProvider enabled={!!ai?.aiAvailable && ai.mode !== "MANUAL" && canEdit}>
        <ImpactModelChain
          projectSlug={slug}
          model={project.impactModel}
          canvasImpact={project.leanCanvas?.impact ?? null}
          legacyProblem={project.leanCanvas?.problem?.trim() || null}
          canEdit={canEdit}
          ai={ai ?? undefined}
          canvasAi={canvasAi ?? undefined}
        />
      </CanvasIterateProvider>
      {!tDocs && <DocumentComments slug={slug} entity="impactModel" />}

      <p className="mt-2 text-xs text-dark-slate/40">
        {t("impactShared")}{" "}
        <Link href={`/projects/${slug}/lean-canvas`} className="text-coral hover:underline">
          {t("canvasLink")}
        </Link>
      </p>
      <p className="mt-1 text-xs text-dark-slate/40">
        <a href="https://socialleancanvas.com/templates/" target="_blank" rel="noopener noreferrer" className="hover:text-coral">
          {tCanvas("attribution")}
        </a>
      </p>
    </div>
  );
}
