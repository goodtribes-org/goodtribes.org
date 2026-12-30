export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import DocTop from "@/components/dokument/DocTop";
import { isOnePlace } from "@/lib/featureFlags";
import { getLeanCanvasHistory } from "./actions";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import LeanCanvasGrid from "./LeanCanvasGrid";
import LeanCanvasComments from "./LeanCanvasComments";
import DocumentComments from "@/components/DocumentComments";
import LeanCanvasHistory from "./LeanCanvasHistory";
import { CUSTOMER_MODEL_EXTRA_BLOCKS, LEAN_CANVAS_BLOCKS, LEGACY_LEAN_CANVAS_BLOCKS } from "./fields";
import { Link } from "@/i18n/navigation";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import type { Locale } from "next-intl";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { getCanvasAiContext } from "@/lib/canvasAi";
import { loadPendingWork } from "@/lib/pendingWork";
import type { PendingCount } from "@/lib/pendingWorkRules";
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
  await notFoundUnlessVisible(slug, "dreamGuest");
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
  await notFoundUnlessVisible(slug, "dreamGuest");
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
  const pendingRevisions: Record<string, PendingCount> = {};
  if (session?.user?.id && (canEdit || canComment || canPropose)) {
    const { byField } = await loadPendingWork(project.id, session.user.id, { entity: "leanCanvas", hideAgents: aiOn });
    for (const [field, c] of byField) pendingRevisions[field.slice("leanCanvas.".length)] = c;
  }
  // Sidor som hålls aktuella (#487).
  const review = canComment ? await loadPageReview(project.id, { kind: "leanCanvas" }, canvas?.updatedAt ?? null) : null;
  // vet/antar marking ships dark behind the ai-project-start flag.
  const ai = aiOn
    ? await getCanvasAiContext(project.id, "leanCanvas")
    : null;

  const legacy = canvas ? LEGACY_LEAN_CANVAS_BLOCKS.filter((b) => canvas[b.field]?.trim()) : [];
  const tField = await getTranslations({ locale, namespace: "LeanCanvasHistory" });


  const comments = await prisma.leanCanvasComment.findMany({
    where: { projectSlug: slug, hiddenAt: null },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { id: true, name: true } } },
  });

  // Ett projekt, en plats (#1073): what belongs to the document is by its heading.
  const one = await isOnePlace(session?.user?.id);
  const talk = <LeanCanvasComments projectSlug={slug} comments={comments} canComment={canComment} currentUserId={session?.user?.id ?? null} />;
  const tDocs = one ? await getTranslations({ locale, namespace: "OnePlace.docs" }) : null;

  return (
    <div data-doc data-plain>
      {tDocs ? (
        <DocTop slug={slug} entity="leanCanvas" title={t("pageHeading")} lead={tDocs("lead.canvas")} review={review} hideAgents={aiOn} talk={{ count: comments.length, body: talk }}
          history={{ load: getLeanCanvasHistory.bind(null, slug), fields: [...LEAN_CANVAS_BLOCKS, ...CUSTOMER_MODEL_EXTRA_BLOCKS, ...LEGACY_LEAN_CANVAS_BLOCKS].map((b) => ({ key: b.field, label: tField(`field${b.translationKey}` as Parameters<typeof tField>[0]) })) }} />
      ) : (
        <>
          <WorkspacePageHeader
            title={t("pageHeading")}
            help={t("helpText")}
            action={<LeanCanvasHistory projectSlug={slug} />}
          />
          <SectionIntro introKey="leanCanvasPage" />
          {review && session?.user?.id && <PageReviewRow slug={slug} review={review} userId={session.user.id} isLead={canEdit} className="mb-4" />}
        </>
      )}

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
          proposalsHere={one}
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
        <section data-flat className="mt-6 rounded-lg border border-dashed border-dark-slate/20 p-4">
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

      {!one && (
        <>
          <DocumentComments slug={slug} entity="leanCanvas" />
          {talk}
        </>
      )}
    </div>
  );
}
