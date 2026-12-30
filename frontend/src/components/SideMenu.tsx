"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { signOut, useSession } from "next-auth/react";
import { Link, usePathname } from "@/i18n/navigation";
import {
  Menu,
  X,
  Home,
  Compass,
  Sprout,
  Building2,
  UserRound,
  FolderKanban,
  Pin,
  PinOff,
  type LucideIcon,
  LogOut,
} from "lucide-react";
import RailChevron from "@/components/workspace/RailChevron";
import { buildSimpleProjectNav } from "@/lib/projectSimpleNav";
import { setProjectMenuPinned, useProjectMenuContext, useProjectMenuPinned, type ProjectMenuContext } from "@/lib/projectMenuStore";

type Item = { href: string; label: string };
type Section = { key: string; title: string; icon: LucideIcon; items: Item[] };

// Top-level /projects/<segment> routes that are NOT a project slug.
const NON_SLUG_PROJECT_SEGMENTS = new Set(["new"]);

function projectSlugFrom(pathname: string): string | null {
  const m = pathname.match(/^\/projects\/([^/]+)/);
  if (!m || NON_SLUG_PROJECT_SEGMENTS.has(m[1])) return null;
  return m[1];
}

function isActive(pathname: string, href: string) {
  const path = href.split("?")[0];
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * Hamburger + slide-in drawer left of the logo (GitHub/Kayak style). Replaces
 * the old inline Skapa/Utforska/Drömfabriken links. "Dynamic" in two ways:
 * a context section for where the user currently is (a project, site-admin,
 * their account) is shown first, and the section containing the current page
 * is highlighted.
 */
export default function SideMenu() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const t = useTranslations("Nav");
  const tProject = useTranslations("ProjectSideNav");
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => setMounted(true), []);

  // Close whenever navigation happens (a Link click inside the drawer, or back/forward).
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    const aside = asideRef.current;
    // Into the drawer: the current page if it's listed, otherwise the close button.
    const current = aside?.querySelector<HTMLElement>('[aria-current="page"]');
    (current ?? closeRef.current)?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
      // Keep Tab inside the drawer while it's open (aria-modal).
      if (e.key === "Tab" && aside) {
        const f = [...aside.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")].filter((el) => el.offsetParent !== null);
        if (f.length === 0) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      // Back to the menu button, unless a link moved focus elsewhere.
      if (!document.activeElement || document.activeElement === document.body || aside?.contains(document.activeElement)) opener?.focus();
    };
  }, [open]);

  // PROTOTYPE: the project page publishes its context (projectMenuStore), so
  // the drawer can hold that project's full, phase-aware tool menu.
  const projectContext = useProjectMenuContext();
  // In the three-column workspace the project's rooms are already beside the
  // menu on a wide screen (#933), so it holds only the site's own sections,
  // unfolded as on every other page.
  const inWorkspace = open && (!!projectContext?.onePlace || (!!projectContext?.roomsBeside && window.matchMedia("(min-width: 1024px)").matches));
  const pinned = useProjectMenuPinned();

  const { data: session } = useSession();
  const loggedIn = !!session?.user;

  // Menyn efter avsikt (målbilden, beslut 7, Niklas 2026-12-11): Upptäck,
  // Förverkliga, Organisationer och Mitt GoodTribes. Parked pages aren't
  // here (lib/parkedRoutes.ts).
  const discover: Section = {
    key: "discover",
    title: t("discover"),
    icon: Compass,
    items: [
      { href: "/projects", label: t("discoverProjects") },
      { href: "/ideas", label: t("discoverIdeas") },
      { href: "/challenges", label: t("discoverChallenges") },
      { href: "/utlysningar", label: t("discoverFundingCalls") },
      { href: "/micro-tasks", label: t("discoverMicroTasks") },
      { href: "/mentors", label: t("discoverMentors") },
      { href: "/skill", label: t("discoverSkills") },
    ],
  };
  const realize: Section = {
    key: "realize",
    title: t("realize"),
    icon: Sprout,
    items: [
      // One way in (#214): Drömguiden, for every project.
      { href: "/projects/new", label: t("yourDream") },
      { href: "/how-it-works", label: t("howItWorks") },
    ],
  };
  const orgs: Section = {
    key: "orgs",
    title: t("orgs"),
    icon: Building2,
    items: [
      { href: "/org", label: t("orgsAll") },
      ...(loggedIn ? [{ href: "/org/new", label: t("orgsNew") }] : []),
    ],
  };
  const mine: Section | null = loggedIn
    ? {
        key: "mine",
        title: t("myGoodTribes"),
        icon: UserRound,
        items: [
          { href: "/my-goodtribes", label: t("myDay") },
          { href: "/my-goodtribes?tab=overview", label: t("myOverview") },
          { href: "/notifications", label: t("myNotifications") },
          { href: "/profile", label: t("myProfile") },
          { href: "/settings", label: t("mySettings") },
        ],
      }
    : null;
  const slug = projectSlugFrom(pathname);
  // Without the project's own context (it publishes it when its page has
  // loaded), the same five rooms with what the address tells.
  const project: Section | null = slug
    ? {
        key: "project",
        title: t("thisProject"),
        icon: FolderKanban,
        items: buildSimpleProjectNav(tProject as unknown as (k: string, v?: Record<string, string>) => string, { slug }).map((e) => ({ href: e.href, label: e.label })),
      }
    : null;

  // Context section first: whatever area the user is in right now.
  const context: Section | null = project;

  const rest = [discover, realize, orgs, mine].filter(
    (s): s is Section => !!s && s !== context,
  );

  // Inside a project the room that owns the page is the current one (the
  // canvas belongs to Resan, the wiki to Teamet), never "Projekt" as well.
  const room = slug
    ? buildSimpleProjectNav(tProject as unknown as (k: string, v?: Record<string, string>) => string, { slug }).find((e) => e.matches(pathname))
    : undefined;
  const activeHref =
    room?.href ??
    [context, ...rest]
      .flatMap((s) => s?.items ?? [])
      .map((i) => i.href)
      .filter((h) => isActive(pathname, h))
      // Most specific match wins (/projects/x/tasks over /projects/x, /projects/new over /projects).
      .sort((a, b) => b.length - a.length)[0];

  const drawer = (
    <div className="fixed inset-0 z-[10001]" role="dialog" aria-modal="true" aria-label={t("menu")}>
      <button
        type="button"
        aria-label={t("closeMenu")}
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-dark-slate/30 animate-[fadeIn_150ms_ease-out]"
      />
      <aside ref={asideRef} className="absolute left-0 top-0 bottom-0 w-80 max-w-[85vw] bg-[#FBFBF9] shadow-xl flex flex-col animate-[slideIn_180ms_ease-out]">
        <div className="flex items-center justify-between px-4 h-[calc(var(--header-h)-1px)] border-b border-muted-teal/30 shrink-0">
          <span className="font-semibold text-dark-slate">{t("menu")}</span>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("closeMenu")}
            className="gt-control flex items-center justify-center rounded-lg text-dark-slate/60 hover:text-dark-slate hover:bg-dry-sage/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 text-sm">
          <Link
            href="/"
            className={`flex items-center gap-3 mx-2 px-3 py-2 rounded-lg ${
              pathname === "/" ? "bg-mint text-action font-semibold" : "text-dark-slate/80 hover:bg-dry-sage/20"
            }`}
          >
            <Home className="w-4 h-4" />
            {t("home")}
          </Link>
          {inWorkspace ? null : projectContext && projectContext.slug === slug ? (
            <ProjectTools
              ctx={projectContext}
              pinned={pinned}
              onPin={() => {
                setProjectMenuPinned(!pinned);
                setOpen(false);
              }}
            />
          ) : (
            <>
              {context && <MenuSection section={context} activeHref={activeHref} highlighted defaultOpen />}
              {project && context === project && (
                <p className="mx-5 mt-1 mb-2 text-[11px] text-dark-slate/40">{t("projectAllSections")}</p>
              )}
            </>
          )}

          {rest.map((s) => (
            // Inside a project the site-wide sections start folded, so the
            // project's tools stay at the top without a long scroll.
            <MenuSection key={s.key} section={s} activeHref={activeHref} defaultOpen={inWorkspace || !projectContext} />
          ))}

          {/* Signing in and out lives top right (AuthNav: the "Logga in"
              button, or the profile menu). The profile menu isn't shown on a
              phone, so there the way out is here. */}
          {loggedIn && (
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/" })}
              className="mx-2 mb-3 mt-4 flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm text-dark-slate/80 hover:bg-dry-sage/30 md:hidden"
            >
              <LogOut className="h-4 w-4" aria-hidden /> {t("logOut")}
            </button>
          )}
        </nav>
      </aside>
    </div>
  );

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("menu")}
        aria-expanded={open}
        data-tour="nav-discover"
        className="shrink-0 p-2 -ml-1 rounded-lg text-dark-slate/70 hover:text-dark-slate hover:bg-dry-sage/20 border border-transparent hover:border-muted-teal/40 transition-colors"
      >
        <Menu className="w-5 h-5" />
      </button>
      {/* Portal to <body>: SiteHeader is its own z-30 stacking context, which
          would otherwise trap the drawer underneath page content/overlays. */}
      {mounted && open && createPortal(drawer, document.body)}
    </>
  );
}

function MenuSection({
  section,
  activeHref,
  highlighted,
  defaultOpen,
}: {
  section: Section;
  activeHref: string | undefined;
  highlighted?: boolean;
  defaultOpen: boolean;
}) {
  const containsActive = section.items.some((i) => i.href === activeHref);
  const [expanded, setExpanded] = useState(defaultOpen || containsActive);
  const Icon = section.icon;

  return (
    <div className={`mt-2 ${highlighted ? "mx-2 rounded-xl bg-dry-sage/15 pb-2" : ""}`}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={`gt-control w-full flex items-center gap-3 px-5 py-2 text-sm font-semibold uppercase tracking-widest ${
          highlighted ? "px-3 text-seagrass" : "text-secondary-ink hover:text-dark-slate"
        }`}
      >
        <Icon className="w-4 h-4" />
        <span className="flex-1 text-left">{section.title}</span>
        <RailChevron open={expanded} />
      </button>
      {expanded &&
        section.items.map((item) => {
          const active = item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`gt-control flex items-center ${highlighted ? "mx-1" : "mx-2"} pl-10 pr-3 py-1.5 rounded-lg ${
                active
                  ? "bg-mint text-action font-semibold"
                  : "text-dark-slate/75 hover:text-dark-slate hover:bg-dry-sage/20"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
    </div>
  );
}

// PROTOTYPE: the project's menu inside the drawer — seven entries
// (lib/projectSimpleNav.ts). Merged entries open their first tab; HubTabs on
// those pages reach the rest, and the phase tools live on the phase overview.
function ProjectTools({ ctx, pinned, onPin }: { ctx: ProjectMenuContext; pinned: boolean; onPin: () => void }) {
  const t = useTranslations("Nav");
  const tProject = useTranslations("ProjectSideNav");
  const pathname = usePathname();
  const entries = buildSimpleProjectNav(
    tProject as unknown as (k: string, v?: Record<string, string>) => string,
    ctx,
  );

  return (
    <div className="mt-2 mx-2 rounded-xl bg-dry-sage/15 pb-2">
      <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-seagrass">
          <FolderKanban className="w-4 h-4" /> {t("thisProject")}
        </span>
        <button
          type="button"
          onClick={onPin}
          title={pinned ? t("unpinMenuTitle") : t("pinMenuTitle")}
          className="hidden lg:flex items-center gap-1 rounded-full border border-muted-teal/40 bg-white px-2 py-0.5 text-[11px] font-medium text-dark-slate/60 hover:text-dark-slate"
        >
          {pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />} {pinned ? t("unpinMenu") : t("pinMenu")}
        </button>
      </div>
      {entries.map((e) => {
        const Icon = e.icon;
        const active = e.matches(pathname);
        return (
          <Link
            key={e.key}
            href={e.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 mx-1 pl-4 pr-3 py-2 rounded-lg ${
              active ? "bg-mint text-action font-semibold" : "text-dark-slate/80 hover:text-dark-slate hover:bg-dry-sage/20"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span className="truncate">{e.label}</span>
            {!!e.badge && <span className="ml-auto rounded-full bg-coral/15 px-1.5 text-[11px] font-bold text-coral">{e.badge}</span>}
          </Link>
        );
      })}
    </div>
  );
}
