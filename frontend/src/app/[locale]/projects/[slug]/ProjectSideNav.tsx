"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Building2, ChevronDown, Compass, FolderKanban, LayoutGrid, PanelLeftClose, PanelLeftOpen, PinOff, Sprout, type LucideIcon } from "lucide-react";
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
    { slug, phase, isOwner, inboxCount, threeColumns: alwaysShown },
  );

  // The three-column workspace always shows labels.
  const icons = iconOnly && !alwaysShown;
  const row = (key: string, label: string, href: string, Icon: LucideIcon, active: boolean, badge?: number) => (
    <Link
      key={key}
      href={href}
      aria-current={active ? "page" : undefined}
      title={icons ? label : undefined}
      aria-label={icons ? label : undefined}
      className={`flex items-center rounded-lg py-2 mx-2 text-sm border-l-4 transition-colors ${icons ? "justify-center px-0" : "gap-3 pl-3 pr-2"} ${
        active
          ? alwaysShown
            ? "border-transparent bg-[#E8F3D6] text-dark-slate font-bold"
            : "border-coral bg-coral/10 text-dark-slate font-bold"
          : "border-transparent text-dark-slate/60 hover:bg-dark-slate/[0.05] hover:text-dark-slate"
      }`}
    >
      <span className="relative shrink-0">
        <Icon className="w-4 h-4" strokeWidth={2} />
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
    // Niklas's sketch (2026-12-20) with Codex's four ways in (Niklas: "Gör
    // som codex föreslår"): GoodTribes leads to the start page; then
    // Upptäck, Förverkliga, Organisationer and Mitt GoodTribes; then this
    // project, whose name is its Hem (the work overview, with the inbox
    // count), and its rooms; at the bottom Samtal, Notiser, the profile and
    // "Om och kontakt". Always with labels: no "Bara symboler" here.
    const mode = "full" as const;
    const site: { key: string; label: string; href: string; Icon: LucideIcon; active: boolean }[] = [
      { key: "discover", label: tNav("discover"), href: "/projects", Icon: Compass, active: pathname === "/projects" },
      { key: "realize", label: tNav("realize"), href: "/projects/new", Icon: Sprout, active: pathname === "/projects/new" },
      { key: "orgs", label: tNav("orgs"), href: "/org", Icon: Building2, active: pathname === "/org" || pathname.startsWith("/org/") },
      { key: "mine", label: tRail("myGoodTribes"), href: "/my-goodtribes", Icon: LayoutGrid, active: pathname.startsWith("/my-goodtribes") },
    ];
    const home = entries.find((e) => e.key === "home");
    const rooms = entries.filter((e) => e.key !== "home");
    const homeActive = !!home?.matches(pathname);
    return (
      <div
        className="hidden lg:block relative shrink-0 border-r border-[#E2E2E0] bg-[#FBFBF9]"
        style={{ width: "var(--rail-w, 16rem)" }}
      >
        <div className="sticky top-0 flex h-screen flex-col overflow-y-auto py-4" style={{ scrollbarWidth: "none" }}>
          <Link href="/" aria-label={tRail("startPage")} className="mb-3 flex items-center gap-2.5 px-4 py-1">
            <LogoMark size={32} />
            <span aria-hidden className="text-[21px] font-bold tracking-tight text-dark-slate">GoodTribes</span>
          </Link>
          <div className="mx-3 mb-3">
            <SearchButton rail={mode} />
          </div>
          <nav aria-label={tRail("siteNav")} className="space-y-0.5">
            {site.map((e) => row(e.key, e.label, e.href, e.Icon, e.active))}
          </nav>
          <div className="mt-5">
            <div className={`mx-2 flex items-center rounded-lg ${homeActive ? "bg-[#E8F3D6]" : ""}`}>
              <Link
                href={home?.href ?? `/projects/${slug}`}
                title={title}
                aria-current={homeActive ? "page" : undefined}
                aria-label={`${title}, ${tRail("projectHome")}${home?.badge ? `, ${tRail("inboxCount", { count: home.badge })}` : ""}`}
                className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-sm font-bold text-dark-slate"
              >
                {logoUrl ? (
                  <img src={toProxyUrl(logoUrl)} alt="" className="h-5 w-5 shrink-0 rounded object-contain" />
                ) : (
                  <FolderKanban aria-hidden className="h-4 w-4 shrink-0 text-seagrass" strokeWidth={2} />
                )}
                <span aria-hidden className="min-w-0">
                  <span className="line-clamp-2 leading-tight">{title}</span>
                  {/* Where the name leads (Codex, #840): the project's Hem, and how many wait in its inbox. */}
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-dark-slate/55">
                    {tRail("projectHome")}
                    {!!home?.badge && (
                      <span className="rounded-full bg-coral/15 px-1.5 font-bold text-coral">
                        {tRail("inboxShort")} {home.badge}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setRoomsOpen(!roomsOpen)}
                aria-expanded={roomsOpen}
                aria-label={roomsOpen ? tRail("hideRooms", { project: title ?? "" }) : tRail("showRooms", { project: title ?? "" })}
                className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-dark-slate/60 hover:bg-dark-slate/[0.05] hover:text-dark-slate"
              >
                <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${roomsOpen ? "" : "-rotate-90"}`} strokeWidth={2} />
              </button>
            </div>
            {roomsOpen && (
              <nav aria-label={t("navGroupsLabel")} className="mt-0.5 space-y-0.5">
                {rooms.map((e) => row(e.key, e.label, e.href, e.icon, e.matches(pathname), e.badge))}
              </nav>
            )}
          </div>
          <div className="mt-auto space-y-0.5 pt-6">
            <div className="mx-2 space-y-0.5">
              {session?.user && <HeaderMine rail={mode} />}
              {session?.user ? <AuthNav rail={mode} /> : <div className="px-2 py-1"><AuthNav /></div>}
              <AboutLinks />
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
