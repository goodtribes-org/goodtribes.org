export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { hasProjectRole, isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import LeanCanvasGrid from "./LeanCanvasGrid";
import LeanCanvasComments from "./LeanCanvasComments";
import DocumentComments from "@/components/DocumentComments";
import LeanCanvasHistory from "./LeanCanvasHistory";
import { LEGACY_LEAN_CANVAS_BLOCKS } from "./fields";
import { Link } from "@/i18n/navigation";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import type { Locale } from "next-intl";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { getCanvasAiContext } from "@/lib/canvasAi";
import { agentUserIds } from "@/lib/aiAgents";
import CanvasAiBar from "@/components/ai/CanvasAiBar";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import SectionIntro from "@/components/help/SectionIntro";
import PageReviewRow from "@/components/PageReviewRow";
import { loadPageReview } from "@/lib/pageReviews";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  return { title: `${project.title} — Social Lean Canvas` };
}

export default async function LeanCanvasPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "LeanCanvasPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      publishedAt: true,
      hiddenAt: true,
      leanCanvas: { include: { updatedBy: { select: { name: true } } } },
    },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;
  const canComment = session?.user?.id ? await isRealMember(project.id, session.user.id) : false;
  // Everyone else logged in proposes a change instead (#290), on a published project.
  const canPropose = !!session?.user?.id && !canEdit && !!project.publishedAt && !project.hiddenAt;
  const canvas = project.leanCanvas;
  // Proposed changes waiting per block (#290/#592): leads see them all and
  // decide on /changes, other members see their own.
  // GoodTribes' own suggestions (#596) show in the box next to the block when
  // the AI marking is on, so they aren't counted twice.
  const aiOn = await isFeatureEnabled("ai-project-start", session?.user?.id);
  const hideAgents = aiOn ? { authorId: { notIn: [...(await agentUserIds())] } } : {};
  const pendingRevisions: Record<string, { count: number; firstId: string }> = {};
  if (session?.user?.id && (canEdit || canComment || canPropose)) {
    const seeAll = canEdit || (await isSiteAdmin(session.user.id));
    const rows = await prisma.projectRevision.findMany({
      where: { projectId: project.id, status: "PENDING", field: { startsWith: "leanCanvas." }, ...hideAgents, ...(seeAll ? {} : { authorId: session.user.id }) },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true },
    });
    for (const r of rows) {
      const key = r.field.slice("leanCanvas.".length);
      pendingRevisions[key] = pendingRevisions[key] ? { ...pendingRevisions[key], count: pendingRevisions[key].count + 1 } : { count: 1, firstId: r.id };
    }
  }
  // Sidor som hålls aktuella (#487).
  const review = canComment ? await loadPageReview(project.id, { kind: "leanCanvas" }, canvas?.updatedAt ?? null) : null;
  // vet/antar marking ships dark behind the ai-project-start flag.
  const ai = aiOn
    ? await getCanvasAiContext(project.id, "leanCanvas")
    : null;

  const legacy = canvas ? LEGACY_LEAN_CANVAS_BLOCKS.filter((b) => canvas[b.field]?.trim()) : [];
  const tField = await getTranslations({ locale, namespace: "LeanCanvasHistory" });

  const helpGuide = await prisma.academyGuide.findFirst({
    // Old title kept until the production guide has been renamed.
    where: { title: { in: ["Så använder du Social Lean Canvas", "Så använder du Lean Canvas"] }, published: true },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  const helpHref = helpGuide ? `/academy/${helpGuide.id}` : "/academy?category=Projektledning";

  const comments = await prisma.leanCanvasComment.findMany({
    where: { projectSlug: slug, hiddenAt: null },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { id: true, name: true } } },
  });

  return (
    <div>
      <WorkspacePageHeader
        title={t("pageHeading")}
        help={t("helpText")}
        helpMoreHref={helpHref}
        helpMoreLabel={t("helpGuideLink")}
        action={<LeanCanvasHistory projectSlug={slug} />}
      />
      <SectionIntro introKey="leanCanvasPage" />
      {review && session?.user?.id && <PageReviewRow slug={slug} review={review} userId={session.user.id} isLead={canEdit} className="mb-4" />}

      {ai?.aiAvailable && <CanvasAiBar projectSlug={slug} entity="leanCanvas" stepKey={ai.stepKey} mode={ai.mode} canEdit={canEdit} />}
      <CanvasIterateProvider enabled={!!ai?.aiAvailable && ai.mode !== "MANUAL" && canEdit}>
        <LeanCanvasGrid
          projectSlug={slug}
          canvas={canvas}
          canEdit={canEdit}
          canPropose={canPropose}
          provenance={ai?.provenance}
          suggestions={ai?.suggestions}
          pendingRevisions={pendingRevisions}
        />
      </CanvasIterateProvider>
      <p className="mt-2 text-sm">
        <Link href={`/projects/${slug}/customer-model`} className="text-coral hover:underline">
          {t("customerModelLink")}
        </Link>
        <span className="mx-2 text-dark-slate/20">·</span>
        <Link href={`/projects/${slug}/impact-model`} className="text-coral hover:underline">
          {t("impactModelLink")}
        </Link>
      </p>
      <p className="mt-2 text-xs text-dark-slate/40">
        <a href="https://socialleancanvas.com" target="_blank" rel="noopener noreferrer" className="hover:text-coral">
          {t("attribution")}
        </a>
      </p>

      {canvas && legacy.length > 0 && (
        <section className="mt-6 rounded-lg border border-dashed border-dark-slate/20 p-4">
          <h2 className="text-sm font-bold text-dark-slate">{t("legacyHeading")}</h2>
          <p className="mt-1 text-xs text-dark-slate/50">{t("legacyNote")}</p>
          <div className="mt-3 space-y-3">
            {legacy.map((b) => (
              <div key={b.field}>
                <h3 className="text-xs font-bold text-dark-slate uppercase tracking-wide">
                  {tField(`field${b.translationKey}` as Parameters<typeof tField>[0])}
                </h3>
                <p className="text-sm text-dark-slate/80 whitespace-pre-wrap mt-0.5">{canvas[b.field]}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <DocumentComments slug={slug} entity="leanCanvas" />

      <LeanCanvasComments
        projectSlug={slug}
        comments={comments}
        canComment={canComment}
        currentUserId={session?.user?.id ?? null}
      />
    </div>
  );
}
