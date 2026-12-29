import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { isCommercialLegalType } from "@/lib/legalType";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";
import type { Locale } from "next-intl";
import ProjectMenuRow from "./ProjectMenuRow";
import ProjectTopNav from "./ProjectTopNav";
import BackToProject from "./(public)/BackToProject";

// What stands above every public page of a project: for the team the way
// between the page and the work, and on a page of its own the way back.
export default async function PublicTop({ slug, locale }: { slug: string; locale: string }) {
  const [session, t, project] = await Promise.all([
    auth(),
    getTranslations("ProjectPage"),
    prisma.project.findUnique({
      where: { slug },
      select: { id: true, title: true, summary: true, description: true, contentLocale: true, phase: true, legalType: true, logoUrl: true, translations: locale !== routing.defaultLocale ? { where: { locale } } : false },
    }),
  ]);
  if (!project) return null;
  const userId = session?.user?.id;
  const [member, admin, ticked] = await Promise.all([
    userId ? prisma.projectMember.findUnique({ where: { projectId_userId: { projectId: project.id, userId } }, select: { role: true } }) : null,
    userId ? isSiteAdmin(userId) : false,
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
  ]);
  const { title } = resolveProjectContent(project, project.translations, locale as Locale);
  const inTeam = !!member && member.role !== "FOLLOWER";
  return (
    <>
      <ProjectTopNav slug={slug} title={title} isOwner={isLeadRole(member?.role) || admin} isCommercial={isCommercialLegalType(project.legalType)} phase={project.phase} completedChecklistKeys={ticked.map((c) => c.itemKey)} centerTitle titleInHeader={false} logoUrl={project.logoUrl} />
      {(inTeam || admin) && <ProjectMenuRow slug={slug} />}
      <BackToProject slug={slug} label={t("backTo", { title })} />
    </>
  );
}
