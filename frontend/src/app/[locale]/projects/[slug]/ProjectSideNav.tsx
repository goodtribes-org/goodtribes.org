"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Building2, ChevronDown, Compass, FolderHeart, LayoutGrid, PanelLeftClose, PanelLeftOpen, PinOff, Sprout, type LucideIcon } from "lucide-react";
import { railRowClass } from "@/components/workspace/rail";
import AboutLinks from "@/components/workspace/AboutLinks";
import { useState } from "react";
import { buildSimpleProjectNav } from "@/lib/projectSimpleNav";
import { setProjectMenuIconOnly, setProjectMenuPinned, useProjectMenuIconOnly, useProjectMenuPinned } from "@/lib/projectMenuStore";
import type { ProjectPhaseValue } from "@/lib/projectPhase";
import { useSession } from "next-auth/react";
import LogoMark from "@/components/LogoMark";
import SearchButton from "@/components/SearchButton";
import HeaderMine from "@/components/HeaderMine";
import AuthNav from "@/components/AuthNav";
import { useRailIcons } from "@/components/workspace/columns";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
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
  const railIcons = useRailIcons();
  const { data: session } = useSession();
  const tNav = useTranslations("Nav");
  const tRail = useTranslations("WorkspaceRail");
  const [roomsOpen, setRoomsOpen] = useState(true);
  if (!pinned && !alwaysShown) return null;

  const entries = buildSimpleProjectNav(
    t as unknown as (k: string, v?: Record<string, string>) => string,
    { slug, phase, isOwner, inboxCount, threeColumns: alwaysShown },
  );

  // The three-column workspace folds to icons when its handle is dragged shut (#929).
  const icons = alwaysShown ? railIcons : iconOnly;
  const row = (key: string, label: string, href: string, Icon: LucideIcon, active: boolean, badge?: number) => (
    <Link
      key={key}
      href={href}
      aria-current={active ? "page" : undefined}
      title={icons ? label : undefined}
      aria-label={icons ? label : undefined}
      className={
        alwaysShown
          ? `${railRowClass(icons ? "icon" : "full")} ${active ? "!bg-[#DDF39B] font-bold" : ""}`
          : `flex items-center rounded-lg py-2 mx-2 text-sm border-l-4 transition-colors ${icons ? "justify-center px-0" : "gap-3 pl-3 pr-2"} ${
              active ? "border-coral bg-coral/10 text-dark-slate font-bold" : "border-transparent text-dark-slate/60 hover:bg-dark-slate/[0.05] hover:text-dark-slate"
            }`
      }
    >
      <span className="relative shrink-0">
        <Icon className={alwaysShown ? "h-[18px] w-[18px]" : "w-4 h-4"} strokeWidth={2} />
        {icons && !!badge && <span className="absolute -right-1.5 -top-1.5 h-2 w-2 rounded-full bg-coral" aria-hidden />}
      </span>
      {!icons && <span className="truncate">{label}</span>}
      {!icons && !!badge && <span className="ml-auto rounded-full bg-coral/15 px-1.5 text-[11px] font-bold text-coral">{badge}</span>}
    </Link>
  );

  const control = "flex items-center gap-1.5 rounded-lg p-1.5 text-[11px] font-medium text-dark-slate/45 hover:bg-dark-slate/[0.05] hover:text-dark-slate";

  // #840: the whole left column of the three-column workspace. On wide
  // screens the site header is gone, so what it held lives here: GoodTribes,
  // the menu, the project, its rooms, and at the bottom search, conversations,
  // your page and your profile. Below lg the header and the bottom bar stay.
  if (alwaysShown) {
    // Niklas's sketches (2026-12-20 and #929) with Codex's four ways in:
    // GoodTribes leads to the start page; then Upptäck, Förverkliga,
    // Organisationer and Mitt GoodTribes; then this project and its rooms (the
    // inbox count on Hem); last Samtal, Notiser, the profile and "Om och
    // kontakt". Dragged almost shut it's icons only.
    const mode = icons ? "icon" : "full";
    const site: { key: string; label: string; href: string; Icon: LucideIcon; active: boolean }[] = [
      { key: "discover", label: tNav("discover"), href: "/projects", Icon: Compass, active: pathname === "/projects" },
      { key: "realize", label: tNav("realize"), href: "/projects/new", Icon: Sprout, active: pathname === "/projects/new" },
      { key: "orgs", label: tNav("orgs"), href: "/org", Icon: Building2, active: pathname === "/org" || pathname.startsWith("/org/") },
      { key: "mine", label: tRail("myGoodTribes"), href: "/my-goodtribes", Icon: LayoutGrid, active: pathname.startsWith("/my-goodtribes") },
    ];
    return (
      // z-20: the profile's and search's own layers go over the middle's cards.
      <div className="relative z-20 hidden shrink-0 lg:block" style={{ width: "var(--rail-now)" }}>
        <div className="sticky top-0 flex h-[var(--column-h,100vh)] flex-col overflow-y-auto px-2.5 pb-3 pt-4" style={{ scrollbarWidth: "none" }}>
          <Link href="/" aria-label={tRail("startPage")} className={`flex items-center gap-2 px-1 ${icons ? "justify-center" : ""}`}>
            <LogoMark size={32} />
            {!icons && <span aria-hidden className={`${newHomeDisplayFont.className} truncate text-xl font-extrabold tracking-tight text-dark-slate`}>GoodTribes</span>}
          </Link>
          <div className="mt-3">
            <SearchButton rail={mode} />
          </div>
          <nav aria-label={tRail("siteNav")} className="mt-2.5">
            {site.map((e) => row(e.key, e.label, e.href, e.Icon, e.active))}
          </nav>
          <div className="mt-3 border-t-2 border-[#1F5C70] pt-3">
            <p className={icons ? "sr-only" : "m-0 px-2 text-[13px] font-bold text-[#1F5C70]"}>{tRail("activeProject")}</p>
            <button
              type="button"
              onClick={() => setRoomsOpen(!roomsOpen)}
              aria-expanded={roomsOpen}
              title={title}
              aria-label={`${title}. ${roomsOpen ? tRail("hideRooms", { project: title ?? "" }) : tRail("showRooms", { project: title ?? "" })}`}
              className={`${railRowClass(mode)} text-left font-bold`}
            >
              {logoUrl ? (
                <img src={toProxyUrl(logoUrl)} alt="" className="h-5 w-5 shrink-0 rounded object-contain" />
              ) : (
                <FolderHeart aria-hidden className="h-[18px] w-[18px] shrink-0 text-action" strokeWidth={2} />
              )}
              {!icons && <span aria-hidden className="line-clamp-2 min-w-0 flex-1 hyphens-auto leading-tight [overflow-wrap:anywhere]">{title}</span>}
              {!icons && <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 transition-transform ${roomsOpen ? "" : "-rotate-90"}`} strokeWidth={2} />}
            </button>
            {roomsOpen && <nav aria-label={t("navGroupsLabel")}>{entries.map((e) => row(e.key, e.label, e.href, e.icon, e.matches(pathname), e.badge))}</nav>}
          </div>
          <div className="mt-3 border-t border-[#C5D6E2] pt-2">
            {session?.user && <HeaderMine rail={mode} />}
            {session?.user ? <AuthNav rail={mode} /> : <div className="px-2 py-1"><AuthNav /></div>}
            <AboutLinks rail={mode} />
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
