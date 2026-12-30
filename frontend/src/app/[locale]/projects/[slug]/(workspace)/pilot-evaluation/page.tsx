export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import PhaseWorksheetForm from "@/components/PhaseWorksheetForm";
import { updatePilotEvaluation } from "./actions";
import type { Locale } from "next-intl";
import DocumentProposals from "@/components/DocumentProposals";
import DocumentComments from "@/components/DocumentComments";
import DocTop from "@/components/dokument/DocTop";
import { isOnePlace } from "@/lib/featureFlags";

const TEXT_FIELDS = ["successCriteria", "executionNotes", "resultsSummary"] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  return { title: `${project.title} — Pilotutvärdering` };
}

export default async function PilotEvaluationPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "PilotEvaluationPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, title: true, pilotEvaluation: true },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;

  const values: Record<string, string | null> = {
    successCriteria: project.pilotEvaluation?.successCriteria ?? null,
    executionNotes: project.pilotEvaluation?.executionNotes ?? null,
    resultsSummary: project.pilotEvaluation?.resultsSummary ?? null,
  };

  const one = await isOnePlace(session?.user?.id);
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-dark-slate">{t("title")}</h1>
      </div>

      {one ? <DocTop slug={slug} entity="pilotEvaluation" /> : <DocumentProposals slug={slug} entity="pilotEvaluation" />}
      <PhaseWorksheetForm
        projectSlug={slug}
        namespace="PilotEvaluationForm"
        textFields={TEXT_FIELDS}
        values={values}
        decision={{
          key: "decision",
          value: project.pilotEvaluation?.decision ?? "PENDING",
          options: [
            { value: "PENDING", labelKey: "decisionPending" },
            { value: "GO", labelKey: "decisionGo" },
            { value: "NO_GO", labelKey: "decisionNoGo" },
          ],
        }}
        canEdit={canEdit}
        action={updatePilotEvaluation}
      />
      {!one && <DocumentComments slug={slug} entity="pilotEvaluation" />}
    </div>
  );
}
