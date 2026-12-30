import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getCreditEvidence } from "@/lib/creditEvidence";
import { publishMissing, unpublishBlockers } from "@/lib/projectVisibility";
import { isCommercialLegalType } from "@/lib/legalType";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import EditProjectForm from "./EditProjectForm";
import DeleteProjectButton from "@/components/DeleteProjectButton";
import { isLeadRole } from "@/lib/authz";
import { parseColumnMap, parseStatusOptions } from "@/lib/githubColumnMap";
import { routing } from "@/i18n/routing";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import type { Locale } from "next-intl";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { getProjectAiSettings } from "@/lib/aiMode";
import { getAiCreditStatus } from "@/lib/aiCredits";
import { getPersonShareStatus } from "@/lib/aiLimits";
import SettingsRoom from "@/components/ledning/SettingsRoom";
import { isOnePlace } from "@/lib/featureFlags";
import AiModeSettings from "./AiModeSettings";
import ModelSection from "./ModelSection";
import FounderVetoSection from "./FounderVetoSection";
import { founderVetoChoices, getFounderVetoState } from "@/lib/founderVeto";


export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "EditProjectPage" }),
  ]);
  if (!session?.user?.id) redirect("/login");

  const [project, skills, userOrgs] = await Promise.all([
    prisma.project.findUnique({
      where: { slug },
      include: {
        members: { where: { userId: session.user.id } },
        neededSkills: { select: { skillId: true } },
        githubBoard: true,
        ownershipInterests: {
          orderBy: { createdAt: "asc" },
          include: { user: { select: { id: true, name: true, image: true } } },
        },
        translations: { where: { locale: "en" }, select: { title: true, summary: true, description: true } },
      },
    }),
    prisma.skill.findMany({ select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } }),
    prisma.organisation.findMany({
      where: { OR: [{ ownerId: session.user.id }, { members: { some: { userId: session.user.id } } }] },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!project) redirect("/projects");

  // Invoicing (#226): only a commercial project without a paraply-AB yet
  // has anything to apply for.
  const needsInvoicing = isCommercialLegalType(project.legalType) && !project.commercialUmbrellaEntityId;
  const invoicingRequest = needsInvoicing
    ? await prisma.sandboxGraduationRequest.findFirst({
        where: { projectId: project.id },
        orderBy: { createdAt: "desc" },
        select: { status: true, decisionNote: true },
      })
    : null;

  const checklistItems =
    project.phase === "IDEA" || project.phase === "SPRINT"
      ? await prisma.initiativeChecklistItem.findMany({
          where: { projectId: project.id, completedAt: { not: null } },
          select: { itemKey: true },
        })
      : [];

  const role = project.members[0]?.role;
  if (!isLeadRole(role)) redirect(`/projects/${slug}`);

  const isOwner = role === "FOUNDER";

  // AI mode settings ship dark behind the ai-project-start flag, and only
  // appear once an Anthropic key is configured (they'd control nothing
  // otherwise).
  const [aiSettings, aiBudget, myShare, evidence] = (await isAiProjectStartAvailable(session.user.id))
    ? await Promise.all([getProjectAiSettings(project.id), getAiCreditStatus(project.id), getPersonShareStatus(project.id, session.user.id), getCreditEvidence({ id: project.id, slug })])
    : [null, null, null, null];

  const [veto, vetoChoice] = await Promise.all([getFounderVetoState(project), founderVetoChoices(project)]);

  const github = project.githubBoard
    ? {
        projectInput: project.githubBoard.projectUrl ?? `${project.githubBoard.ownerLogin}/${project.githubBoard.projectNumber}`,
        projectTitle: project.githubBoard.projectTitle,
        statusOptions: parseStatusOptions(project.githubBoard.statusOptions),
        columnMap: parseColumnMap(project.githubBoard.columnMap),
        lastSyncedAt: project.githubBoard.lastSyncedAt?.toISOString() ?? null,
        lastSyncError: project.githubBoard.lastSyncError,
      }
    : null;
  const blockers = project.publishedAt ? await unpublishBlockers(project) : [];
  const missing = publishMissing(project);
  const startedCount = project.publishedAt && !project.hiddenAt ? await prisma.project.count({ where: { startedFromProjectId: project.id } }) : 0;
  const founderName = (await prisma.user.findUnique({ where: { id: project.ownerId }, select: { name: true } }))?.name ?? null;

  if (await isOnePlace(session.user.id)) {
    // The project's own organisation is always a choice, or saving would take it away.
    const own = project.orgId && !userOrgs.some((o) => o.id === project.orgId) ? await prisma.organisation.findUnique({ where: { id: project.orgId }, select: { id: true, name: true } }) : null;
    return (
      <SettingsRoom
        project={project}
        skills={skills}
        orgs={own ? [own, ...userOrgs] : userOrgs}
        english={locale === routing.defaultLocale ? { existing: project.translations[0] ?? null } : null}
        github={github}
        blockers={blockers}
        missing={missing}
        startedCount={startedCount}
        invoice={needsInvoicing ? invoicingRequest : undefined}
        veto={{ mode: veto.mode, holds: veto.holds, choices: vetoChoice.choices, freeChoice: vetoChoice.freeChoice, founderName, isFounder: project.ownerId === session.user.id }}
        help={aiSettings && aiBudget ? { initial: aiSettings, credits: aiBudget, myShare, evidence } : null}
        founder={isOwner}
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <WorkspacePageHeader title={t("heading")} help={t("helpText")} />
      <EditProjectForm
        slug={slug}
        projectId={project.id}
        showTranslationSuggest={locale === routing.defaultLocale}
        existingEnTranslation={project.translations[0] ?? null}
        skills={skills}
        orgs={userOrgs}
        currentSkillIds={project.neededSkills.map((s) => s.skillId)}
        currentOrgId={project.orgId}
        github={github}
        initial={{
          title: project.title,
          slogan: project.slogan,
          summary: (project as typeof project & { summary: string | null }).summary,
          description: project.description,
          vision: project.vision,
          phase: project.phase,
          publishedAt: project.publishedAt?.toISOString() ?? null,
          needsInvoicing,
          abandonedAt: project.abandonedAt?.toISOString() ?? null,
          category: project.category,
          tags: project.tags,
          sdgGoals: project.sdgGoals,
          imageUrl: project.imageUrl,
          coverImageUrl: project.coverImageUrl,
          logoUrl: project.logoUrl,
        }}
        completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
        invoicingRequest={invoicingRequest}
        unpublishBlockers={blockers}
        publishMissing={missing}
        ownershipInterests={project.ownershipInterests.map((i) => ({
          id: i.id,
          user: i.user,
          message: i.message,
          createdAt: i.createdAt.toISOString(),
        }))}
      />
      {/* Förebild (#481): only a published project can be one. */}
      {project.publishedAt && !project.hiddenAt && (
        <ModelSection
          slug={slug}
          allowed={!!project.modelAllowedAt}
          startedCount={startedCount}
        />
      )}
      <FounderVetoSection
        slug={slug}
        mode={veto.mode}
        holds={veto.holds}
        choices={vetoChoice.choices}
        isFounder={project.ownerId === session.user.id}
        freeChoice={vetoChoice.freeChoice}
        founderName={founderName}
      />
      {aiSettings && aiBudget && (
        <AiModeSettings
          slug={slug}
          initial={aiSettings}
          credits={aiBudget}
          myShare={myShare}
          evidence={evidence}
        />
      )}
      {isOwner && (
        <div className="mt-12 pt-8 border-t border-red-200">
          <h2 className="text-sm font-semibold text-red-700 mb-2">{t("dangerZoneHeading")}</h2>
          <p className="text-xs text-dark-slate/60 mb-4">{t("dangerZoneWarning")}</p>
          <DeleteProjectButton slug={slug} />
        </div>
      )}
    </div>
  );
}
