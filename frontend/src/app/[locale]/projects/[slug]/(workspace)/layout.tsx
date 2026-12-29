import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import ProjectTopNav from "../ProjectTopNav";
import ProjectSideNav from "../ProjectSideNav";
import HubTabs from "../HubTabs";
import PhaseProgressStrip from "../PhaseProgressStrip";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { countProjectInbox } from "@/lib/projectInbox";
import { isOnlyGuest } from "@/lib/projectGuests";
import GuestNav from "../GuestNav";
import { isFeatureEnabled, isOnePlace } from "@/lib/featureFlags";
import ProjectFrame from "../ProjectFrame";
import WorkspaceFrame from "../WorkspaceFrame";
import VisitMark from "../VisitMark";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug, "dreamGuest");
  const [session, project] = await Promise.all([
    auth(),
    prisma.project.findUnique({ where: { slug }, select: { id: true, title: true, legalType: true, phase: true, logoUrl: true, publishedAt: true } }),
  ]);
  if (!project) notFound();

  // A guest on a draft (#617) gets only the Dröm phase's pages in the menu;
  // the rest of the workspace is closed to them.
  if (!project.publishedAt && (await isOnlyGuest(project.id, session?.user?.id))) {
    return (
      <div className="px-6">
        <GuestNav slug={slug} title={project.title} />
        {children}
      </div>
    );
  }

  // Ett projekt, en plats (#1073): one frame and one menu for the whole project.
  if (await isOnePlace(session?.user?.id)) return <ProjectFrame slug={slug}>{children}</ProjectFrame>;

  const [isOwner, checklistItems, threeColumns] = await Promise.all([
    session?.user?.id
      ? hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES)
      : Promise.resolve(false),
    prisma.initiativeChecklistItem.findMany({
      where: { projectId: project.id, completedAt: { not: null } },
      select: { itemKey: true },
    }),
    isFeatureEnabled("arbetsyta-tre-kolumner", session?.user?.id),
  ]);

  const inboxCount = isOwner && session?.user?.id ? await countProjectInbox({ id: project.id, slug }, session.user.id) : 0;

  if (threeColumns) {
    return (
      <WorkspaceFrame
        slug={slug}
        project={project}
        isOwner={isOwner}
        completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
        inboxCount={inboxCount}
      >
        {children}
      </WorkspaceFrame>
    );
  }

  return (
    <>
      <VisitMark slug={slug} />
      <ProjectTopNav
        slug={slug}
        title={project.title}
        logoUrl={project.logoUrl}
        isOwner={isOwner}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
        phaseStrip={<PhaseProgressStrip projectId={project.id} slug={slug} viewing={project.phase} inHeader />}
      />
      {/* Full-bleed, as before the side rail was removed: pages that fill the
          width (Att göra, Färdplan, ...) keep doing so; pages with their own
          max-width still centre themselves. On desktop it also cancels the
          <main>'s top/bottom padding (pt-8/pb-12) and grows to fill it, so
          the side menu runs from the header's line down to the footer's. */}
      <div className="flex flex-1 lg:-mt-8 lg:-mb-12" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
        <ProjectSideNav
          slug={slug}
          isOwner={isOwner}
          inboxCount={inboxCount}
          isCommercial={isCommercialLegalType(project.legalType)}
          phase={project.phase}
          completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
          topOffset={0}
        />
        <div className="flex-1 min-w-0 px-6 lg:pt-8 lg:pb-12">
          <HubTabs slug={slug} isCommercial={isCommercialLegalType(project.legalType)} isLead={isOwner} />
          {children}
        </div>
      </div>
    </>
  );
}
