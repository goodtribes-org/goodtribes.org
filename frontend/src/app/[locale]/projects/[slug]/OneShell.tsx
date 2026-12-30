"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";
import FrameEdge from "@/components/workspace/FrameEdge";
import WorkspaceAside, { WORKSPACE_ASIDE_ID, WORKSPACE_ASIDE_OPENER_ID } from "@/components/workspace/WorkspaceAside";
import { OnePlaceMode, ThreeColumnMode } from "@/components/workspace/WorkspaceMode";
import { useMenuNarrow, useReadingRoom } from "@/components/workspace/columns";
import { setProjectMenuContext } from "@/lib/projectMenuStore";
import { findPage, pathInProject } from "@/lib/projectMenu";
import { OneMenuBar, OneMenuColumn, OneProjectName, type OneMenuProps } from "./OneMenu";

// The frame itself (#1073): menu | work | what helps the work. Which page it
// holds decides how it stands: a visitor's page has its own white boxes on the
// sky, a board takes the whole width, and a phase has its line of steps.
export default function OneShell({ menu, color, open, publishedAt = null, phaseLine, overview, overviewTitle, children }: { menu: OneMenuProps; color: string; open: boolean; /** Since when everyone can see the project. */ publishedAt?: string | null; phaseLine: React.ReactNode; overview: React.ReactNode; overviewTitle: string; children: React.ReactNode }) {
  const { slug, phase, viewer } = menu;
  const path = pathInProject(usePathname(), slug) ?? "";
  const found = findPage(path), page = found?.page;
  // Answers and settings stand alone: nothing beside them (Niklas' plan).
  const quiet = found?.room.key === "waiting" || found?.room.key === "settings";
  // The visitor's pages that have become one surface stand on the frame's own.
  const oneSurface = path === "/faq" || path === "/ekonomi" || path === "/kommentarer" || path === "/teamet";
  const reading = useReadingRoom();
  // The plan over time (Gantt) needs the width; the month beside its day doesn't.
  const plan = useSearchParams().get("view") === "gantt" && path === "/calendar";
  const wide = (!!page?.wide && !reading) || plan;
  const narrow = useMenuNarrow();
  // The ☰ menu then holds only the site's own sections.
  useEffect(() => {
    setProjectMenuContext({ slug, phase, isOwner: viewer.lead, isCommercial: viewer.commercial, onePlace: true });
    return () => setProjectMenuContext(null);
  }, [slug, phase, viewer.lead, viewer.commercial]);

  return (
    <OnePlaceMode publishedAt={publishedAt}>
      <div data-three-col data-one data-project-inner data-narrow={narrow ? "" : undefined} data-wide-room={wide ? "" : undefined} className="relative -mt-6 flex lg:-mt-8" style={{ "--c": color, "--t": `color-mix(in oklab, ${color} 12%, white)` } as React.CSSProperties}>
        <OneMenuBar {...menu} />
        <OneMenuColumn {...menu} />
        {!narrow && <FrameEdge of="menu" />}
        <div data-work data-open-page={open && !oneSurface ? "" : undefined} className="relative px-4 pb-12 pt-3 sm:px-6 lg:pt-4">
          {found?.room.key !== "home" && <OneProjectName {...menu} />}
          {page?.label?.startsWith("phase_") && <div data-phase-line className="mb-3">{phaseLine}</div>}
          {/* The page's own "Visa …" button when the right column has no room (WorkspaceAside). */}
          <div id={WORKSPACE_ASIDE_OPENER_ID} data-phase-line className="mb-3 empty:hidden" />
          <ThreeColumnMode>{children}</ThreeColumnMode>
        </div>
        <FrameEdge of="middle" />
        <aside id={WORKSPACE_ASIDE_ID} className="relative hidden shrink-0 self-start xl:sticky xl:block xl:max-h-[var(--column-h)] xl:overflow-y-auto xl:empty:hidden" />
        <WorkspaceAside title={overviewTitle} fallback sheetOnly={wide || quiet}>{overview}</WorkspaceAside>
      </div>
    </OnePlaceMode>
  );
}
