"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Bell, ChevronDown, Home, MoreHorizontal, PanelLeft, PanelRight, Settings, UserPlus, type LucideIcon } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { OPEN_ASIDE_EVENT, setMenuNarrow, useAsideClosed, useMenuNarrow } from "@/components/workspace/columns";
import { findPage, pagesFor, pathInProject, phasePath, ROOMS, type MenuPage, type Room, type RoomKey, type Viewer } from "@/lib/projectMenu";
import { toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { toProxyUrl } from "@/lib/storageUrl";
import { DISPLAY } from "./pageStyle";

export type OneMenuProps = {
  slug: string;
  title: string;
  logoUrl: string | null;
  phase: ProjectPhaseValue;
  viewer: Viewer;
  /** Someone who can still join. */
  canJoin: boolean;
  /** What waits for this person's answer. */
  waiting: number;
};

const roomOf = (key: RoomKey) => ROOMS.find((r) => r.key === key)!;
const MAIN = ROOMS.filter((r) => !["home", "waiting", "settings"].includes(r.key));
const openOverview = () => window.dispatchEvent(new Event(OPEN_ASIDE_EVENT));

function useMenu({ slug, phase, viewer, waiting, canJoin }: OneMenuProps) {
  const t = useTranslations("OnePlace");
  const tPhase = useTranslations("ProjectPhase");
  const path = pathInProject(usePathname(), slug) ?? "";
  const found = findPage(path);
  const base = `/projects/${slug}`;
  // A document without a row of its own is found under Underlag.
  const isHere = (p: MenuPage) => found?.page === p || (!!found && !found.page.label && found.room.key === "docs" && p.label === "groundwork");
  const pageLabel = (p: MenuPage) => (p.label!.startsWith("phase_") ? tPhase(p.label!.slice(6) as "IDEA") : t(`page.${p.label}` as "page.tasks"));
  const rooms = MAIN.map((room) => ({ room, icon: room.icon as LucideIcon, label: t(`room.${room.key}` as "room.tasks"), note: room.key === "journey" ? tPhase(toDisplayPhase(phase)) : null, count: 0 }));
  const own = [
    ...(viewer.lead && waiting > 0 ? [{ room: roomOf("waiting"), icon: Bell, label: t("room.waiting"), note: null, count: waiting }] : []),
    ...(viewer.lead ? [{ room: roomOf("settings"), icon: Settings, label: t("room.settings"), note: null, count: 0 }] : []),
  ];
  return { t, path, found, base, isHere, phasePage: phasePath(phase), pageLabel, rooms, own, canJoin, viewer, hrefOf: (room: Room) => `${base}${(pagesFor(room, viewer)[0] ?? room.pages[0]).path}` };
}
type Menu = ReturnType<typeof useMenu>;
type Entry = Menu["rooms"][number];

const rowClass = (on: boolean) => `flex min-h-12 w-full items-center gap-3 rounded-2xl text-left text-base font-semibold outline-offset-2 ${on ? "bg-[var(--c)] text-white" : "text-dark-slate hover:bg-[var(--t)]"}`;

function RoomRow({ menu, entry, narrow = false, onGo }: { menu: Menu; entry: Entry; narrow?: boolean; onGo?: () => void }) {
  const { room, icon: Icon, label, note, count } = entry;
  const on = menu.found?.room.key === room.key;
  const pages = pagesFor(room, menu.viewer);
  return (
    <li>
      <Link href={menu.hrefOf(room)} onClick={onGo} aria-current={on ? "true" : undefined} title={narrow ? label : undefined} aria-label={narrow ? (count ? `${label} (${count})` : label) : undefined} className={`${rowClass(on)} ${narrow ? "justify-center" : "px-3.5"}`}>
        <span className="relative shrink-0"><Icon className="h-5 w-5" aria-hidden />{narrow && count > 0 && <span aria-hidden className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 rounded-full bg-[#E25600]" />}</span>
        {!narrow && <span className="min-w-0 flex-1 break-words leading-tight">{label}</span>}
        {!narrow && note && <span className="shrink-0 text-sm font-normal">{note}</span>}
        {!narrow && count > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-[#C94A00] px-1.5 text-sm font-bold text-white">{count}</span>}
      </Link>
      {/* The pages of the room you're in, and only those. */}
      {on && !narrow && pages.length > 1 && (
        <ul className="my-1 ml-[25px] border-l-2 border-[var(--t)] pl-2">
          {pages.map((p) => {
            const here = menu.isHere(p);
            const now = p.path === menu.phasePage;
            return (
              <li key={p.path}>
                <Link href={`${menu.base}${p.path}`} onClick={onGo} aria-current={here ? "page" : undefined} className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-[15px] leading-tight ${here ? "bg-[var(--t)] font-semibold text-dark-slate" : "text-dark-slate/80 hover:bg-[var(--t)] hover:text-dark-slate"}`}>
                  <span className="min-w-0 flex-1">{menu.pageLabel(p)}</span>
                  {now && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--c)]"><span className="sr-only">{menu.t("weAreHere")}</span></span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

const joinClass = "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[var(--c)] text-base font-semibold text-[var(--c)] hover:bg-[var(--t)]";

/** The left column, from 1024 px. */
export function OneMenuColumn(props: OneMenuProps) {
  const menu = useMenu(props);
  const { t, found, base, rooms, own, canJoin } = menu;
  const narrow = useMenuNarrow();
  const closed = useAsideClosed();
  const home = found?.room.key === "home";
  const quiet = `flex min-h-11 w-full items-center gap-3 rounded-2xl text-[15px] text-dark-slate/80 hover:bg-[var(--t)] hover:text-dark-slate ${narrow ? "justify-center" : "px-3.5"}`;
  return (
    // The column ends where its rows do (Niklas); the sticky box follows along.
    <div data-one-menu className="relative hidden shrink-0 self-stretch lg:block">
      <nav aria-label={t("menuLabel")} className="sticky top-[calc(var(--top)+12px)] mb-6 mt-3 max-h-[calc(var(--column-h)-24px)] overflow-y-auto rounded-[22px] bg-white p-2.5 shadow-[0_1px_2px_rgba(18,72,108,.06),0_10px_30px_-14px_rgba(18,72,108,.28)]" style={{ scrollbarWidth: "thin" }}>
        <Link href={base} aria-current={home ? "page" : undefined} title={narrow ? props.title : undefined} aria-label={t("toFirstPage", { project: props.title })} className={`${rowClass(home)} mb-1.5 !min-h-14 py-2 ${narrow ? "justify-center" : "px-2.5"}`}>
          <ProjectMark {...props} on={home} />
          {!narrow && <b className={`${DISPLAY} min-w-0 flex-1 text-[17px] font-semibold leading-tight tracking-[-.01em] [overflow-wrap:anywhere]`}>{props.title}</b>}
        </Link>
        <ul className="space-y-0.5">{rooms.map((e) => <RoomRow key={e.room.key} menu={menu} entry={e} narrow={narrow} />)}</ul>
        {own.length > 0 && <ul className="mt-2 space-y-0.5 border-t border-dark-slate/10 pt-2">{own.map((e) => <RoomRow key={e.room.key} menu={menu} entry={e} narrow={narrow} />)}</ul>}
        {canJoin && (
          <div className="mt-2 border-t border-dark-slate/10 pt-3">
            <Link href={`${base}#ga-med`} title={narrow ? t("join") : undefined} aria-label={narrow ? t("join") : undefined} className={joinClass}><UserPlus className="h-5 w-5" aria-hidden />{!narrow && t("join")}</Link>
          </div>
        )}
        <div className="mt-2 border-t border-dark-slate/10 pt-2">
          <button type="button" onClick={openOverview} title={narrow ? t("overview") : undefined} aria-label={narrow ? t("overview") : undefined} className={`${quiet} ${closed ? "" : "xl:hidden"}`}><PanelRight className="h-5 w-5 shrink-0" aria-hidden />{!narrow && t("overview")}</button>
          <button type="button" onClick={() => setMenuNarrow(!narrow)} aria-expanded={!narrow} title={narrow ? t("widen") : undefined} aria-label={narrow ? t("widen") : undefined} className={quiet}><PanelLeft className="h-5 w-5 shrink-0" aria-hidden />{!narrow && t("narrow")}</button>
        </div>
      </nav>
    </div>
  );
}

function ProjectMark({ title, logoUrl, on, size = 36 }: { title: string; logoUrl: string | null; on: boolean; size?: number }) {
  return logoUrl ? (
    <img src={toProxyUrl(logoUrl)} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-lg bg-white object-contain" />
  ) : (
    <span aria-hidden style={{ width: size, height: size }} className={`${DISPLAY} grid shrink-0 place-items-center rounded-full text-base font-bold ${on ? "bg-white text-[var(--c)]" : "bg-[var(--c)] text-white"}`}>{title.trim().charAt(0).toUpperCase()}</span>
  );
}

/** Whose page this is, under 1024 px, where the menu has no room for the name. */
export function OneProjectName({ slug, title, logoUrl }: Pick<OneMenuProps, "slug" | "title" | "logoUrl">) {
  return (
    <Link href={`/projects/${slug}`} className="mb-1 inline-flex min-h-11 max-w-full items-center gap-2.5 text-[16px] font-semibold text-dark-slate hover:underline lg:hidden">
      <ProjectMark title={title} logoUrl={logoUrl} on={false} size={28} /><span className="min-w-0 truncate">{title}</span>
    </Link>
  );
}

/** The row on top, under 1024 px: Hem, Uppgifter, Resan and Mer with the rest. */
export function OneMenuBar(props: OneMenuProps) {
  const menu = useMenu(props);
  const { t, found, path, base, rooms, own, canJoin } = menu;
  const [more, setMore] = useState(false);
  const box = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => setMore(false), [path]);
  useEffect(() => {
    if (!more) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMore(false); button.current?.focus(); } };
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMore(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", away); };
  }, [more]);

  const near = rooms.slice(0, 2);
  const far = [...rooms.slice(2), ...own];
  // Mer keeps its name: the page's own heading says which room it is.
  const elsewhere = far.find((e) => e.room.key === found?.room.key);
  const cell = (on: boolean) => `flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[13px] font-semibold leading-none ${on ? "bg-[var(--c)] text-white" : "text-dark-slate"}`;
  const waits = own.find((e) => e.count > 0);
  const here = found && [...near, ...far].find((e) => e.room.key === found.room.key);
  const pages = here && !more ? pagesFor(here.room, menu.viewer) : [];
  return (
    <nav ref={box} aria-label={t("menuLabel")} className="sticky top-2 z-30 mb-3 lg:hidden">
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-white p-1.5 shadow-[0_10px_30px_-10px_rgba(18,72,108,.45)]">
        <Link href={base} aria-current={found?.room.key === "home" ? "page" : undefined} className={cell(found?.room.key === "home")}><Home className="h-5 w-5" aria-hidden />{t("room.home")}</Link>
        {near.map(({ room, icon: Icon, label }) => <Link key={room.key} href={menu.hrefOf(room)} aria-current={found?.room.key === room.key ? "true" : undefined} className={cell(found?.room.key === room.key)}><Icon className="h-5 w-5" aria-hidden />{label}</Link>)}
        <button ref={button} type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${cell(!!elsewhere)} relative`}>
          <MoreHorizontal className="h-5 w-5" aria-hidden /><span className="inline-flex max-w-full items-center gap-0.5 leading-tight">{t("more")}<ChevronDown className={`h-3.5 w-3.5 ${more ? "rotate-180" : ""}`} aria-hidden /></span>{elsewhere && <span className="sr-only">, {elsewhere.label}</span>}
          {waits && <span className="absolute right-3 top-1.5 h-2.5 w-2.5 rounded-full bg-[#E25600]"><span className="sr-only">{waits.label}: {waits.count}</span></span>}
        </button>
      </div>
      {more && (
        <div className="absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-160px)] overflow-y-auto rounded-2xl bg-white p-2 shadow-2xl">
          <ul className="space-y-0.5">{far.map((e) => <RoomRow key={e.room.key} menu={menu} entry={e} onGo={() => setMore(false)} />)}</ul>
          <div className="mt-2 space-y-2 border-t border-dark-slate/10 pt-2">
            <button type="button" onClick={() => { setMore(false); button.current?.focus(); openOverview(); }} className={`${rowClass(false)} px-3.5`}><PanelRight className="h-5 w-5" aria-hidden />{t("overview")}</button>
            {canJoin && <Link href={`${base}#ga-med`} onClick={() => setMore(false)} className={joinClass}><UserPlus className="h-5 w-5" aria-hidden />{t("join")}</Link>}
          </div>
        </div>
      )}
      {/* The other pages of the room, one tap away. */}
      {pages.length > 1 && (
        <ul className="mt-2 flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {pages.map((p) => <li key={p.path} className="shrink-0"><Link href={`${base}${p.path}`} aria-current={menu.isHere(p) ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold shadow-sm ${menu.isHere(p) ? "bg-dark-slate text-white" : "bg-white text-dark-slate"}`}>{menu.pageLabel(p)}</Link></li>)}
        </ul>
      )}
    </nav>
  );
}
