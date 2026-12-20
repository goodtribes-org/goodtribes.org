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
import { isFeatureEnabled } from "@/lib/featureFlags";
import { WORKSPACE_ASIDE_ID } from "@/components/workspace/WorkspaceAside";
import AsideResizer from "@/components/workspace/AsideResizer";
import { ThreeColumnMode } from "@/components/workspace/WorkspaceMode";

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
    // #840: menu | work | what supports the work. The phase line spans the
    // work and the right column; the right column only shows when a page
    // fills it (WorkspaceAside) and the screen is wide (xl).
    return (
      <>
        <ProjectTopNav
          slug={slug}
          title={project.title}
          logoUrl={project.logoUrl}
          isOwner={isOwner}
          isCommercial={isCommercialLegalType(project.legalType)}
          phase={project.phase}
          completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
          roomsInSideNav
        />
        <div data-three-col className="flex flex-1 lg:-mt-8 lg:-mb-12 lg:min-h-screen" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
          {/* The old in-page phase bars give way to the phase line, and on wide
              screens the site header gives way to the left column, which holds
              what it held (ProjectSideNav), and the footer goes, so the three
              columns fill the window (Niklas, 2026-12-20). The header is the first <header>
              in the page (components/SiteHeader.tsx). */}
          <style>{`[data-three-col] [data-legacy-phase-strip] { display: none; } @media (min-width: 1024px) { header[data-site-header], footer[data-site-footer] { display: none; } } [data-aside-resizer]:has(+ aside:empty) { display: none; }`}</style>
          <ProjectSideNav
            slug={slug}
            isOwner={isOwner}
            inboxCount={inboxCount}
            isCommercial={isCommercialLegalType(project.legalType)}
            phase={project.phase}
            completedChecklistKeys={checklistItems.map((c) => c.itemKey)}
            topOffset={0}
            alwaysShown
            title={project.title}
            logoUrl={project.logoUrl}
          />
          <AsideResizer side="left" />
          {/* Three columns only (Niklas, 2026-12-20): the phase line sits at
              the top of the work in the middle, and the right column runs the
              full height beside it. */}
          <div className="min-w-0 flex-1 px-4 pt-3 pb-12 sm:px-6 lg:pt-4">
            <div className="mb-4">
              <PhaseProgressStrip projectId={project.id} slug={slug} viewing={project.phase} line />
            </div>
            <HubTabs slug={slug} isCommercial={isCommercialLegalType(project.legalType)} isLead={isOwner} threeColumns />
            <ThreeColumnMode>{children}</ThreeColumnMode>
          </div>
          {/* The handle between the middle and the right column; gone with an empty right column. */}
          <AsideResizer />
          <aside
            id={WORKSPACE_ASIDE_ID}
            style={{ width: "var(--aside-w, max(320px, min(38vw, 560px, calc(100vw - var(--rail-w, 16rem) - 580px))))" }}
            className="hidden shrink-0 self-start border-l border-[#E2E2E0] bg-[#FBFBF9] p-5 xl:sticky xl:top-0 xl:block xl:h-screen xl:overflow-y-auto xl:empty:hidden"
          />
        </div>
      </>
    );
  }

  return (
    <>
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
