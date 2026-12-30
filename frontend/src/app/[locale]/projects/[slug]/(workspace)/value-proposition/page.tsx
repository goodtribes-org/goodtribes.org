export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import DocTop from "@/components/dokument/DocTop";
import { getValuePropositionHistory } from "./actions";
import { VALUE_PROPOSITION_BLOCKS } from "./fields";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import ValuePropositionGrid from "./ValuePropositionGrid";
import ValuePropositionHistory from "./ValuePropositionHistory";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import type { Locale } from "next-intl";
import { isFeatureEnabled, isOnePlace } from "@/lib/featureFlags";
import { getCanvasAiContext } from "@/lib/canvasAi";
import CanvasAiBar from "@/components/ai/CanvasAiBar";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import SectionIntro from "@/components/help/SectionIntro";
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
  return { title: `${project.title} — Värdeerbjudande` };
}

export default async function ValuePropositionPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ValuePropositionPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      valueProposition: { include: { updatedBy: { select: { name: true } } } },
    },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;
  const canvas = project.valueProposition;
  // vet/antar marking ships dark behind the ai-project-start flag.
  const ai = (await isFeatureEnabled("ai-project-start", session?.user?.id))
    ? await getCanvasAiContext(project.id, "valueProposition")
    : null;
  const tDocs = (await isOnePlace(session?.user?.id)) ? await getTranslations({ locale, namespace: "OnePlace.docs" }) : null;
  const tField = await getTranslations({ locale, namespace: "ValuePropositionHistory" });


  return (
    <div data-doc data-plain>
      {tDocs ? (
        <DocTop slug={slug} entity="valueProposition" title={t("heading")} lead={tDocs("lead.value")} hideAgents={!!ai}
          history={{ load: getValuePropositionHistory.bind(null, slug), fields: VALUE_PROPOSITION_BLOCKS.map((b) => ({ key: b.field, label: tField(`field${b.translationKey}` as Parameters<typeof tField>[0]) })) }} />
      ) : (
        <>
          <WorkspacePageHeader
            title={t("heading")}
            help={t("helpText")}
            action={<ValuePropositionHistory projectSlug={slug} />}
          />
          <SectionIntro introKey="valuePropositionPage" />

          <DocumentProposals slug={slug} entity="valueProposition" hideAgents={!!ai} />
        </>
      )}
      {ai?.aiAvailable && <CanvasAiBar projectSlug={slug} entity="valueProposition" stepKey={ai.stepKey} mode={ai.mode} canEdit={canEdit} />}
      <CanvasIterateProvider enabled={!!ai?.aiAvailable && ai.mode !== "MANUAL" && canEdit}>
        <ValuePropositionGrid
          projectSlug={slug}
          canvas={canvas}
          canEdit={canEdit}
          provenance={ai?.provenance}
          suggestions={ai?.suggestions}
        />
      </CanvasIterateProvider>
      {!tDocs && <DocumentComments slug={slug} entity="valueProposition" />}
    </div>
  );
}
