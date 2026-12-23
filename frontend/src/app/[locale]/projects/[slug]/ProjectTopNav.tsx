"use client";

import type React from "react";
import { setProjectMenuContext } from "@/lib/projectMenuStore";

import { Link, usePathname } from "@/i18n/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toProxyUrl } from "@/lib/storageUrl";
import { useTranslations } from "next-intl";
import type { ProjectPhaseValue } from "@/lib/projectPhase";
import { buildSimpleProjectNav } from "@/lib/projectSimpleNav";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// Empty element in the site header ([locale]/layout.tsx) the tabs portal into.
export const PROJECT_NAV_SLOT_ID = "project-nav-slot";
// Element right after the GoodTribes logo where the project name is shown
// (replacing the "GoodTribes" wordmark and Beta badge on project pages).
export const PROJECT_TITLE_SLOT_ID = "project-title-slot";

/**
 * The project's five rooms (Hem, Resan, Arbetet, Teamet, Pengar och beslut —
 * lib/projectSimpleNav.ts) as tabs in the site header (portal into its
 * slot), where the phase bars don't take the place. Each room's own pages
 * are tabs on the page itself (HubTabs).
 */
export default function ProjectTopNav({
  slug,
  title,
  isOwner,
  isCommercial,
  phase,
  completedChecklistKeys,
  phaseStrip,
  centerTitle = false,
  titleInHeader = true,
  logoUrl = null,
  roomsInSideNav = false,
}: {
  slug: string;
  title: string;
  /** The project's own logo (#420), small in front of the name. Only an uploaded logo, never a placeholder. */
  logoUrl?: string | null;
  isOwner?: boolean;
  isCommercial?: boolean;
  phase?: ProjectPhaseValue;
  completedChecklistKeys?: string[];
  // PROTOTYPE (proto/phases-top-tools-left): the phase bars in the header on
  // wide screens; the tool tabs move to ProjectSideNav there.
  phaseStrip?: React.ReactNode;
  // The project home (#383): the project's name, large, in the middle of the
  // site header on the GoodTribes row — no tabs or phase bars up there.
  centerTitle?: boolean;
  /** With centerTitle: "wide" is the public page (#972): the name in the very middle
      from lg, and in the page's own card below that, where the header has no room. */
  titleInHeader?: boolean | "wide";
  /** The three-column workspace (#840): on wide screens the rooms are its left column, not header tabs. */
  roomsInSideNav?: boolean;
}) {
  const pathname = usePathname();
  const t = useTranslations("ProjectSideNav");
  const base = `/projects/${slug}`;
  // PROTOTYPE: let the ☰ drawer (SideMenu) show this project's full tool menu.
  const checklistKey = (completedChecklistKeys ?? []).join(",");
  useEffect(() => {
    setProjectMenuContext({ slug, phase, completedChecklistKeys, isOwner, isCommercial, roomsBeside: roomsInSideNav });
    return () => setProjectMenuContext(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, phase, checklistKey, isOwner, isCommercial, roomsInSideNav]);

  const rooms = buildSimpleProjectNav(t as unknown as (k: string, v?: Record<string, string>) => string, { slug, phase, isOwner });

  // The tabs always render inside the site header itself (slot in
  // [locale]/layout.tsx), centred between the logo and the icons. When the
  // header gets too narrow for the labels, they collapse to icons only
  // (label kept as tooltip/aria-label); if even that doesn't fit, the slot
  // scrolls horizontally. Measured rather than a fixed breakpoint, because the
  // header's right side varies (logged in or not, admin tab or not).
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const fullWidthRef = useRef(0);
  useEffect(() => {
    setHeaderSlot(document.getElementById(PROJECT_NAV_SLOT_ID));
    setTitleSlot(document.getElementById(PROJECT_TITLE_SLOT_ID));
    // Tells the header's brand block to show the project name instead of
    // "GoodTribes BETA" (see #site-brand in [locale]/layout.tsx).
    // With the name in the middle, the brand keeps "GoodTribes".
    if (centerTitle) return;
    const brand = document.getElementById("site-brand");
    brand?.setAttribute("data-project", "");
    return () => brand?.removeAttribute("data-project");
  }, [centerTitle]);
  useEffect(() => {
    if (!headerSlot) return;
    const measure = () => {
      const nav = navRef.current;
      if (!nav) return;
      setCompact((wasCompact) => {
        if (!wasCompact) fullWidthRef.current = nav.offsetWidth;
        return fullWidthRef.current > headerSlot.clientWidth;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(headerSlot);
    return () => ro.disconnect();
  }, [headerSlot]);

  const tabClass = (active: boolean) =>
    `flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap ${compact ? "px-2.5" : "px-3"} text-sm border-b-2 -mb-px transition-colors ${
      active
        ? "border-coral text-dark-slate font-semibold"
        : "border-transparent text-dark-slate/65 hover:text-dark-slate hover:border-muted-teal/50"
    }`;

  function roomTab(room: (typeof rooms)[number]) {
    const Icon = room.icon;
    const active = room.matches(pathname);
    return (
      <Link
        key={room.key}
        href={room.href}
        title={compact ? room.label : undefined}
        aria-label={compact ? room.label : undefined}
        className={tabClass(active)}
        aria-current={active ? "page" : undefined}
      >
        <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
        {!compact && room.label}
      </Link>
    );
  }

  const logo = (size: string) =>
    logoUrl ? <img src={toProxyUrl(logoUrl)} alt="" className={`${size} shrink-0 rounded-md object-contain`} /> : null;

  return (
    <>
      {centerTitle && titleInHeader && headerSlot &&
        createPortal(
          <Link
            href={base}
            title={title}
            className={`${newHomeDisplayFont.className} items-center gap-2.5 font-bold leading-tight tracking-tight text-dark-slate ${
              titleInHeader === "wide"
                ? `absolute left-1/2 top-1/2 hidden max-w-[calc(100%-600px)] -translate-x-1/2 -translate-y-1/2 lg:flex ${title.length > 30 ? "text-xl xl:text-2xl" : "text-[28px]"}`
                : "flex self-center px-2 text-[17px] sm:px-3 sm:text-2xl lg:text-[32px]"
            }`}
          >
            {logo("h-8 w-8 sm:h-10 sm:w-10")}
            <span className={titleInHeader === "wide" ? "line-clamp-2 text-balance text-center" : "line-clamp-2 break-words sm:line-clamp-1"}>{title}</span>
          </Link>,
          headerSlot,
        )}
      {!centerTitle && titleSlot &&
        createPortal(
          <span className="flex min-w-0 items-center gap-2">
            {logo("h-7 w-7")}
            <Link
              href={base}
              title={title}
              className="truncate text-seagrass font-semibold text-lg tracking-tight hover:text-dark-slate transition-colors"
            >
              {title}
            </Link>
            {/* Inviting is always one click away for leads (#201), not a
                step in a phase. */}
            {isOwner && (
              <Link
                href={`${base}/members`}
                className="hidden shrink-0 rounded-full border border-seagrass/50 px-2.5 py-0.5 text-xs font-semibold text-seagrass hover:bg-seagrass/10 sm:inline-flex"
              >
                {t("invite")}
              </Link>
            )}
          </span>,
          titleSlot,
        )}
      {!centerTitle && headerSlot &&
        createPortal(
          <>
            {phaseStrip && <div className="hidden lg:flex h-full w-[760px] xl:w-[900px] max-w-full items-center">{phaseStrip}</div>}
            <nav
              ref={navRef}
              data-project-nav
              aria-label={t("navGroupsLabel")}
              // Below sm the rooms are in the menu drawer; squeezed in here they were cut to "⌂ Hc".
              className={`${phaseStrip || roomsInSideNav ? "lg:hidden " : ""}hidden sm:flex shrink-0 items-stretch h-full gap-0.5`}
            >
              {rooms.map(roomTab)}
            </nav>
          </>,
          headerSlot,
        )}

    </>
  );
}
