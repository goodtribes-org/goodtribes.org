export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import PhaseWorksheetForm from "@/components/PhaseWorksheetForm";
import { updateScalingPlan } from "./actions";
import type { Locale } from "next-intl";
import DocumentProposals from "@/components/DocumentProposals";
import DocumentComments from "@/components/DocumentComments";
import DocTop from "@/components/dokument/DocTop";
import { isOnePlace } from "@/lib/featureFlags";

const TEXT_FIELDS = ["goals", "geographies", "capitalPlan", "teamOrLicenseModel"] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  return { title: `${project.title} — Skalningsplan` };
}

export default async function ScalingPlanPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ScalingPlanPage" }),
  ]);

  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, title: true, scalingPlan: true },
  });
  if (!project) notFound();

  const canEdit = session?.user?.id
    ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
    : false;

  const values: Record<string, string | null> = {
    goals: project.scalingPlan?.goals ?? null,
    geographies: project.scalingPlan?.geographies ?? null,
    capitalPlan: project.scalingPlan?.capitalPlan ?? null,
    teamOrLicenseModel: project.scalingPlan?.teamOrLicenseModel ?? null,
  };

  const one = await isOnePlace(session?.user?.id);
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-dark-slate">{t("title")}</h1>
      </div>

      {one ? <DocTop slug={slug} entity="scalingPlan" /> : <DocumentProposals slug={slug} entity="scalingPlan" />}
      <PhaseWorksheetForm
        projectSlug={slug}
        namespace="ScalingPlanForm"
        textFields={TEXT_FIELDS}
        values={values}
        canEdit={canEdit}
        action={updateScalingPlan}
      />
      {!one && <DocumentComments slug={slug} entity="scalingPlan" />}
    </div>
  );
}
