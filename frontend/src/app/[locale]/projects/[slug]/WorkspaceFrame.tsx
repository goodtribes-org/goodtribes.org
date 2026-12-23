import ProjectTopNav from "./ProjectTopNav";
import ProjectSideNav from "./ProjectSideNav";
import HubTabs from "./HubTabs";
import PhaseProgressStrip from "./PhaseProgressStrip";
import { isCommercialLegalType } from "@/lib/legalType";
import { WORKSPACE_ASIDE_ID, WORKSPACE_ASIDE_OPENER_ID } from "@/components/workspace/WorkspaceAside";
import AsideResizer from "@/components/workspace/AsideResizer";
import WorkspaceScene, { EndFigure } from "@/components/workspace/WorkspaceScene";
import { WORKSPACE_CSS } from "@/components/workspace/workspaceCss";
import { ThreeColumnMode } from "@/components/workspace/WorkspaceMode";
import type { LegalType, ProjectPhase } from "@prisma/client";

// #840: menu | work | what supports the work. The phase line spans the
// work and the right column; the right column only shows when a page fills
// it (WorkspaceAside) and the screen is wide (xl). Used by the workspace
// layout and by Hem (/arbetsyta), which lives outside it so its old look
// stays for everyone without the flag.
export default function WorkspaceFrame({
  slug,
  project,
  isOwner,
  completedChecklistKeys,
  inboxCount,
  children,
}: {
  slug: string;
  project: { id: string; title: string; legalType: LegalType; phase: ProjectPhase; logoUrl: string | null };
  isOwner: boolean;
  completedChecklistKeys: string[];
  inboxCount: number;
  children: React.ReactNode;
}) {
  return (
      <>
        <ProjectTopNav
          slug={slug}
          title={project.title}
          logoUrl={project.logoUrl}
          isOwner={isOwner}
          isCommercial={isCommercialLegalType(project.legalType)}
          phase={project.phase}
          completedChecklistKeys={completedChecklistKeys}
          roomsInSideNav
        />
        <div data-three-col className="relative -mt-6 flex flex-1 lg:-mt-8 lg:-mb-12 lg:min-h-screen" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
          {/* On wide screens the site header gives way to the left column,
              which holds what it held (ProjectSideNav), and the footer goes, so
              the three columns fill the window (Niklas, 2026-12-20). */}
          <style>{WORKSPACE_CSS}</style>
          <WorkspaceScene />
          <EndFigure />
          <ProjectSideNav
            slug={slug}
            isOwner={isOwner}
            inboxCount={inboxCount}
            isCommercial={isCommercialLegalType(project.legalType)}
            phase={project.phase}
            completedChecklistKeys={completedChecklistKeys}
            topOffset={0}
            alwaysShown
            title={project.title}
            logoUrl={project.logoUrl}
          />
          <AsideResizer side="left" />
          {/* Three columns only (Niklas, 2026-12-20): the phase line sits at
              the top of the work in the middle, and the right column runs the
              full height beside it. */}
          <div data-work className="relative min-w-0 flex-1 px-4 pt-3 pb-12 sm:px-6 lg:pt-4 min-[1400px]:px-10">
            <div data-phase-line className="mb-3">
              <PhaseProgressStrip projectId={project.id} slug={slug} viewing={project.phase} line />
            </div>
            <HubTabs slug={slug} isCommercial={isCommercialLegalType(project.legalType)} isLead={isOwner} threeColumns />
            {/* The right column's "Visa …" button on narrower screens (WorkspaceAside). */}
            <div id={WORKSPACE_ASIDE_OPENER_ID} data-phase-line className="mb-3 empty:hidden" />
            <ThreeColumnMode>{children}</ThreeColumnMode>
          </div>
          {/* The handle between the middle and the right column; gone with an empty right column. */}
          <AsideResizer />
          <aside
            id={WORKSPACE_ASIDE_ID}
            style={{ width: "var(--aside-now)" }}
            className="relative hidden shrink-0 self-start p-5 pt-6 xl:sticky xl:top-0 xl:block xl:h-[var(--column-h,100vh)] xl:overflow-y-auto xl:empty:hidden"
          />
        </div>
      </>
  );
}
