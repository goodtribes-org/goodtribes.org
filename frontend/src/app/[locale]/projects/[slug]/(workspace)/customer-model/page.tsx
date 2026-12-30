export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import DocTop from "@/components/dokument/DocTop";
import { getLeanCanvasHistory } from "../lean-canvas/actions";
import { CUSTOMER_MODEL_BLOCKS } from "../lean-canvas/fields";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isFeatureEnabled, isOnePlace } from "@/lib/featureFlags";
import { getCanvasAiContext } from "@/lib/canvasAi";
import CanvasAiBar from "@/components/ai/CanvasAiBar";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import LeanCanvasHistory from "../lean-canvas/LeanCanvasHistory";
import CustomerModelGrid from "./CustomerModelGrid";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import SectionIntro from "@/components/help/SectionIntro";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug, "dreamGuest");
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  return { title: `${project.title} — Kundmodell` };
}

export default async function CustomerModelPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug, "dreamGuest");
  const [session, t, tCanvas] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "CustomerModelPage" }),
    getTranslations({ locale, namespace: "LeanCanvasPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, leanCanvas: true },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;
  // Same row as the canvas, so the same AI context (vet/antar, suggestions, review).
  const ai = (await isFeatureEnabled("ai-project-start", session?.user?.id))
    ? await getCanvasAiContext(project.id, "leanCanvas")
    : null;
  const tDocs = (await isOnePlace(session?.user?.id)) ? await getTranslations({ locale, namespace: "OnePlace.docs" }) : null;
  const tField = await getTranslations({ locale, namespace: "LeanCanvasHistory" });

  return (
    <div data-doc data-plain>
      {tDocs ? (
        <DocTop slug={slug} entity="leanCanvas" title={t("pageHeading")} lead={tDocs("lead.customer")} hideAgents={!!ai}
          history={{ load: getLeanCanvasHistory.bind(null, slug), fields: CUSTOMER_MODEL_BLOCKS.map((b) => ({ key: b.field, label: tField(`field${b.translationKey}` as Parameters<typeof tField>[0]) })) }} />
      ) : (
        <>
          <WorkspacePageHeader title={t("pageHeading")} help={t("helpText")} action={<LeanCanvasHistory projectSlug={slug} />} />
          <SectionIntro introKey="customerModelPage" />
        </>
      )}

      {ai?.aiAvailable && <CanvasAiBar projectSlug={slug} entity="leanCanvas" stepKey={ai.stepKey} mode={ai.mode} canEdit={canEdit} />}
      <CanvasIterateProvider enabled={!!ai?.aiAvailable && ai.mode !== "MANUAL" && canEdit}>
        <CustomerModelGrid
          projectSlug={slug}
          canvas={project.leanCanvas}
          canEdit={canEdit}
          provenance={ai?.provenance}
          suggestions={ai?.suggestions}
        />
      </CanvasIterateProvider>

      <p className="mt-2 text-xs text-dark-slate/40">
        {t("shared")}{" "}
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
