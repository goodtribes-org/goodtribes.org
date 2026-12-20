"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, Compass, FolderKanban, Home, PanelLeftClose, PanelLeftOpen, PinOff, UsersRound, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { buildSimpleProjectNav } from "@/lib/projectSimpleNav";
import { setProjectMenuIconOnly, setProjectMenuPinned, useProjectMenuIconOnly, useProjectMenuPinned } from "@/lib/projectMenuStore";
import type { ProjectPhaseValue } from "@/lib/projectPhase";
import { useSession } from "next-auth/react";
import LogoMark from "@/components/LogoMark";
import SearchButton from "@/components/SearchButton";
import HeaderMine from "@/components/HeaderMine";
import AuthNav from "@/components/AuthNav";
import { toProxyUrl } from "@/lib/storageUrl";

/**
 * PROTOTYPE (proto/phases-top-tools-left): the pinned project menu — the
 * same seven entries as the ☰ drawer (lib/projectSimpleNav.ts), shown as a
 * rail on wide screens once pinned from the drawer. The viewer chooses full
 * labels (w-56) or icons only (w-16, label as tooltip), like the original
 * left menu.
 */
export default function ProjectSideNav({
  slug,
  isOwner,
  inboxCount,
  phase,
  topOffset = 490,
  alwaysShown = false,
  title,
  logoUrl,
}: {
  slug: string;
  isOwner?: boolean;
  inboxCount?: number;
  isCommercial?: boolean;
  phase?: ProjectPhaseValue;
  completedChecklistKeys?: string[];
  // Where the rail's fill starts: below the project home's hero (490px), or
  // at the top on pages without a hero (0).
  topOffset?: number;
  // The three-column workspace (#840): the menu is its left column, not
  // something the viewer pins.
  alwaysShown?: boolean;
  /** With alwaysShown: the project's name and logo at the top of the column. */
  title?: string;
  logoUrl?: string | null;
}) {
  const pathname = usePathname();
  const t = useTranslations("ProjectSideNav");
  const pinned = useProjectMenuPinned();
  const iconOnly = useProjectMenuIconOnly();
  const { data: session } = useSession();
  const tNav = useTranslations("Nav");
  const tRail = useTranslations("WorkspaceRail");
  const [roomsOpen, setRoomsOpen] = useState(true);
  if (!pinned && !alwaysShown) return null;

  const entries = buildSimpleProjectNav(
    t as unknown as (k: string, v?: Record<string, string>) => string,
    { slug, phase, isOwner, inboxCount },
  );

  const row = (key: string, label: string, href: string, Icon: LucideIcon, active: boolean, badge?: number) => (
    <Link
      key={key}
      href={href}
      aria-current={active ? "page" : undefined}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? label : undefined}
      className={`flex items-center rounded-lg py-2 mx-2 text-sm border-l-4 transition-colors ${iconOnly ? "justify-center px-0" : "gap-3 pl-3 pr-2"} ${
        active
          ? alwaysShown
            ? "border-transparent bg-[#E8F3D6] text-dark-slate font-bold"
            : "border-coral bg-coral/10 text-dark-slate font-bold"
          : "border-transparent text-dark-slate/60 hover:bg-dark-slate/[0.05] hover:text-dark-slate"
      }`}
    >
      <span className="relative shrink-0">
        <Icon className="w-4 h-4" strokeWidth={2} />
        {iconOnly && !!badge && <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-coral" aria-hidden />}
      </span>
      {!iconOnly && <span className="truncate">{label}</span>}
      {!iconOnly && !!badge && <span className="ml-auto rounded-full bg-coral/15 px-1.5 text-[11px] font-bold text-coral">{badge}</span>}
    </Link>
  );

  const control = "flex items-center gap-1.5 rounded-lg p-1.5 text-[11px] font-medium text-dark-slate/45 hover:bg-dark-slate/[0.05] hover:text-dark-slate";

  // #840: the whole left column of the three-column workspace. On wide
  // screens the site header is gone, so what it held lives here: GoodTribes,
  // the menu, the project, its rooms, and at the bottom search, conversations,
  // your page and your profile. Below lg the header and the bottom bar stay.
  if (alwaysShown) {
    const mode = iconOnly ? "icon" : "full";
    // GoodTribes' own places, then this project and its rooms (the project's
    // own Hem is its name), as in Niklas's sketch (2026-12-20).
    const site: { key: string; label: string; href: string; Icon: LucideIcon; active: boolean }[] = [
      { key: "site-home", label: tRail("home"), href: "/", Icon: Home, active: pathname === "/" },
      { key: "discover", label: tNav("discover"), href: "/projects", Icon: Compass, active: pathname === "/projects" },
      { key: "mine", label: tRail("myProjects"), href: "/my-goodtribes", Icon: UsersRound, active: pathname.startsWith("/my-goodtribes") },
    ];
    const rooms = entries.filter((e) => e.key !== "home");
    const projectHome = `/projects/${slug}`;
    return (
      <div className={`hidden lg:block relative shrink-0 border-r border-[#E2E2E0] bg-[#FBFBF9] transition-[width] ${iconOnly ? "w-16" : "w-64"}`}>
        <div className="sticky top-0 flex h-screen flex-col overflow-y-auto py-4" style={{ scrollbarWidth: "none" }}>
          <Link href="/" aria-label="GoodTribes.org" className={`mb-3 flex items-center gap-2.5 py-1 ${iconOnly ? "justify-center" : "px-4"}`}>
            <LogoMark size={32} />
            {!iconOnly && <span className="text-[21px] font-bold tracking-tight text-dark-slate">GoodTribes</span>}
          </Link>
          <div className={`mb-3 ${iconOnly ? "mx-2" : "mx-3"}`}>
            <SearchButton rail={mode} />
          </div>
          <nav aria-label={tRail("siteNav")} className="space-y-0.5">
            {site.map((e) => row(e.key, e.label, e.href, e.Icon, e.active))}
          </nav>
          <div className="mt-5">
            <div className={`mx-2 flex items-center rounded-lg ${pathname === projectHome ? "bg-[#E8F3D6]" : ""}`}>
              <Link
                href={projectHome}
                title={title}
                aria-label={iconOnly ? title : undefined}
                aria-current={pathname === projectHome ? "page" : undefined}
                className={`flex min-w-0 flex-1 items-center py-2 text-sm font-bold text-dark-slate ${iconOnly ? "justify-center" : "gap-3 pl-4"}`}
              >
                {logoUrl ? (
                  <img src={toProxyUrl(logoUrl)} alt="" className="h-5 w-5 shrink-0 rounded object-contain" />
                ) : (
                  <FolderKanban aria-hidden className="h-4 w-4 shrink-0 text-seagrass" strokeWidth={2} />
                )}
                {!iconOnly && <span className="line-clamp-2 leading-tight">{title}</span>}
              </Link>
              {!iconOnly && (
                <button
                  type="button"
                  onClick={() => setRoomsOpen(!roomsOpen)}
                  aria-expanded={roomsOpen}
                  aria-label={roomsOpen ? tRail("hideRooms", { project: title ?? "" }) : tRail("showRooms", { project: title ?? "" })}
                  className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-dark-slate/60 hover:bg-dark-slate/[0.05] hover:text-dark-slate"
                >
                  <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${roomsOpen ? "" : "-rotate-90"}`} strokeWidth={2} />
                </button>
              )}
            </div>
            {(roomsOpen || iconOnly) && (
              <nav aria-label={t("navGroupsLabel")} className="mt-0.5 space-y-0.5">
                {rooms.map((e) => row(e.key, e.label, e.href, e.icon, e.matches(pathname), e.badge))}
              </nav>
            )}
          </div>
          <div className="mt-auto space-y-0.5 pt-6">
            <div className="mx-2 space-y-0.5">
              {session?.user && <HeaderMine rail={mode} />}
              {session?.user ? <AuthNav rail={mode} /> : <div className="px-2 py-1"><AuthNav /></div>}
            </div>
            <div className={`flex pt-2 ${iconOnly ? "justify-center" : "px-3"}`}>
              <button
                type="button"
                onClick={() => setProjectMenuIconOnly(!iconOnly)}
                title={iconOnly ? "Visa hela menyn" : "Visa bara symboler"}
                aria-label={iconOnly ? "Visa hela menyn" : "Visa bara symboler"}
                className={control}
              >
                {iconOnly ? <PanelLeftOpen className="h-4 w-4" strokeWidth={2} /> : <PanelLeftClose className="h-4 w-4" strokeWidth={2} />}
                {!iconOnly && "Bara symboler"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <nav aria-label={t("navGroupsLabel")} className={`hidden lg:block relative shrink-0 transition-[width] ${iconOnly ? "w-16" : "w-56"}`}>
      {/* The rail spans the full hero height on the project home, but its
          fill starts where the hero's background image ends. */}
      <div className="absolute left-0 right-0 bottom-0 border-r border-[#E2E2E0]" style={{ top: `${topOffset}px`, backgroundColor: "#FBFBF9" }} />
      {topOffset > 0 && <div aria-hidden style={{ height: `${topOffset}px` }} />}
      <div className="sticky top-0 max-h-screen overflow-y-auto py-3" style={{ scrollbarWidth: "none" }}>
        <div className={`mb-1 flex items-center ${iconOnly ? "flex-col gap-1" : "justify-between px-3"}`}>
          <button
            type="button"
            onClick={() => setProjectMenuIconOnly(!iconOnly)}
            title={iconOnly ? "Visa hela menyn" : "Visa bara symboler"}
            aria-label={iconOnly ? "Visa hela menyn" : "Visa bara symboler"}
            className={control}
          >
            {iconOnly ? <PanelLeftOpen className="h-4 w-4" strokeWidth={2} /> : <PanelLeftClose className="h-4 w-4" strokeWidth={2} />}
            {!iconOnly && "Bara symboler"}
          </button>
          {!alwaysShown && (
            <button type="button" onClick={() => setProjectMenuPinned(false)} title="Lossa menyn" aria-label="Lossa menyn" className={control}>
              <PinOff className="h-3.5 w-3.5" strokeWidth={2} />
              {!iconOnly && "Lossa"}
            </button>
          )}
        </div>
        <div className="space-y-0.5">{entries.map((e) => row(e.key, e.label, e.href, e.icon, e.matches(pathname), e.badge))}</div>
      </div>
    </nav>
  );
}
