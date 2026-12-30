import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { pageColor } from "@/lib/projectColor";
import { prisma } from "@/lib/prisma";
import { toProxyUrl } from "@/lib/storageUrl";
import { countWaiting } from "@/lib/waitingRoom";
import { ONE_PLACE_CSS } from "@/components/workspace/onePlaceCss";
import { WORKSPACE_CSS } from "@/components/workspace/workspaceCss";
import OneShell from "./OneShell";
import PhaseProgressStrip from "./PhaseProgressStrip";
import ProjectOverview from "./ProjectOverview";
import ProjectSky from "./ProjectSky";
import VisitMark from "./VisitMark";

// Ett projekt, en plats (#1073, Niklas 2026-12-29): the project's page and its
// workspace in one frame, with one menu for everyone. Used by the two layouts
// and by the map (/arbetsyta) when the flag projektet-pa-en-plats is on. It
// changes where things are, never who may read or do them: that is still
// each page's own check, and the caller has already run notFoundUnlessVisible.
// open: a visitor's page, which brings its own white boxes.
export default async function ProjectFrame({ slug, open = false, children }: { slug: string; open?: boolean; children: React.ReactNode }) {
  const [session, project, t] = await Promise.all([
    auth(),
    prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, legalType: true, phase: true, logoUrl: true, coverImageUrl: true, sdgGoals: true, storyColor: true, publishedAt: true, removedAt: true, hiddenAt: true } }),
    getTranslations("OnePlace"),
  ]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin] = userId ? await Promise.all([getProjectRole(project.id, userId), isSiteAdmin(userId)]) : [null, false];
  const lead = isLeadRole(role) || admin;
  const member = !!role && role !== "FOLLOWER";
  const waiting = lead && userId ? await countWaiting({ project: { id: project.id, slug }, me: userId, realLead: isLeadRole(role) }) : 0;
  return (
    <>
      {/* As raw text: escaped, the > in them would break the rules. */}
      <style dangerouslySetInnerHTML={{ __html: WORKSPACE_CSS + ONE_PLACE_CSS }} />
      <ProjectSky picture={open && project.coverImageUrl ? toProxyUrl(project.coverImageUrl) : null} />
      {member && <VisitMark slug={slug} />}
      <OneShell
        open={open}
        publishedAt={project.publishedAt && !project.removedAt && !project.hiddenAt ? project.publishedAt.toISOString() : null}
        color={pageColor(project)}
        menu={{ slug, title: project.title, logoUrl: project.logoUrl, phase: project.phase, viewer: { lead, loggedIn: !!userId, commercial: isCommercialLegalType(project.legalType) }, canJoin: !member && !lead, waiting }}
        phaseLine={<PhaseProgressStrip projectId={project.id} slug={slug} viewing={project.phase} line />}
        overviewTitle={t("overview")}
        overview={<ProjectOverview project={project} userId={userId} />}
      >
        {children}
      </OneShell>
    </>
  );
}
