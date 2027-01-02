import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import DiscoverTabs from "@/components/DiscoverTabs";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { VALUES, type ValueKey } from "@/components/ny-startsida/values";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { REALIZE_DREAM } from "@/lib/siteSections";
import ListSearch from "./ListSearch";
import { PILL, PILL_DARK, chip, tone } from "./styles";

const display = newHomeDisplayFont.className;

// A public list in the start page's style (Niklas's sketches, 2026-12-23):
// the tabs, a top in the value's colour with its hiker and the search box.
export default function ListPage({ value, base, params, heading, body, searchLabel, tabs = true, header, more, children }: { value: ValueKey; base: string; params: ListParams; heading: string; body: string; searchLabel?: string; tabs?: boolean; /** In place of the top with its hiker. */ header?: ReactNode; /** Under the search box. */ more?: ReactNode; children: ReactNode }) {
  const t = useTranslations("ProjectsPage");
  const v = VALUES[value];
  return (
    <>
      {/* Wider than the site's content column, and larger on a very wide window, like the start page. */}
      <style>{`main:has([data-list-page]){max-width:none;padding:0}@media(min-width:2200px){[data-list-page]{zoom:1.3}}`}</style>
      <div data-list-page className="mx-auto w-full max-w-7xl px-5 pb-6 pt-6 text-[#1B1F1D] sm:px-6">
        {tabs && <DiscoverTabs large />}
        {header ?? <header className={`${tabs ? "mt-5 " : ""}flex overflow-hidden rounded-[24px] md:min-h-[345px] ${v.bg} ${v.ink}`}>
          <div className="flex min-w-0 flex-1 flex-col items-start justify-center p-7 sm:p-10">
            <h1 className={`${display} text-balance text-[36px] font-extrabold leading-[1.03] tracking-tight sm:text-[54px]`}>{heading}</h1>
            <p className="mt-3 max-w-[46ch] text-lg leading-relaxed">{body}</p>
            {searchLabel && <div className="mt-7 w-full"><ListSearch key={params.q ?? ""} base={base} params={params} label={searchLabel} submitLabel={t("search")} /></div>}
            {more}
          </div>
          <div aria-hidden className="relative hidden w-[400px] shrink-0 items-end justify-center md:flex lg:w-[460px]">
            <span className="absolute -bottom-[62%] left-1/2 aspect-square w-[118%] -translate-x-1/2 rounded-full" style={{ background: v.tint }} />
            <img src={v.person} alt="" className="relative h-[290px] w-auto select-none" />
          </div>
        </header>}
        {children}
      </div>
    </>
  );
}

// "20 projekt matchar dina val. Rensa valen", and the controls beside it.
export function ListBar({ value, base, count, filtered, children }: { value: ValueKey; base: string; count: string; filtered: boolean; children: ReactNode }) {
  const t = useTranslations("ProjectsPage");
  return (
    <div className="mb-5 mt-5 flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-base text-[#4A514D]">
        <strong className="text-[#1B1F1D]">{count}</strong>
        {filtered && <> {t("matching")} <Link href={base} className={`font-semibold underline underline-offset-4 ${tone(value).link}`}>{t("clear")}</Link></>}
      </p>
      {children}
    </div>
  );
}

export function EmptyList({ value, person, heading, body, href, cta }: { value: ValueKey; person: ValueKey; heading: string; body: string; href?: string; cta?: string }) {
  return (
    <div className={`flex flex-col items-center gap-3 rounded-[24px] px-6 pt-10 text-center ${tone(value).tint}`}>
      <h2 className={`${display} text-3xl font-extrabold`}>{heading}</h2>
      <p className="max-w-[44ch] text-lg">{body}</p>
      {href && <Link href={href} className={`${PILL} ${PILL_DARK} mt-2`}>{cta}</Link>}
      <img src={VALUES[person].person} alt="" className="mt-4 h-[240px] w-auto" />
    </div>
  );
}

export function PageNumbers({ value, base, params, page, pages }: { value: ValueKey; base: string; params: ListParams; page: number; pages: number }) {
  const t = useTranslations("Pagination");
  if (pages < 2) return null;
  return (
    <nav aria-label={t("label")} className="mt-12 flex flex-wrap items-center justify-center gap-2">
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <Link key={n} href={listUrl(base, params, { page: n > 1 ? String(n) : undefined })} aria-current={n === page ? "page" : undefined} className={`${chip(value, n === page)} min-w-11 justify-center !px-3`}>{n}</Link>
      ))}
      {page < pages && <Link href={listUrl(base, params, { page: String(page + 1) })} className={chip(value, false)}>{t("next")} <ArrowRight className="h-5 w-5" aria-hidden /></Link>}
    </nav>
  );
}

// The way on at the end of a list: share a dream, or what `href` says.
export function ShareDream({ value, heading, body, cta, href = REALIZE_DREAM }: { value: ValueKey; heading: string; body: string; cta: string; href?: string }) {
  const v = VALUES[value];
  return (
    <section className={`mt-16 flex flex-col items-start justify-between gap-6 rounded-[24px] p-7 sm:flex-row sm:items-center sm:p-10 ${v.bg} ${v.ink}`}>
      <div>
        <h2 className={`${display} text-[32px] font-extrabold leading-tight sm:text-[40px]`}>{heading}</h2>
        <p className="mt-2 max-w-[60ch] text-lg">{body}</p>
      </div>
      <Link href={href} className={`${PILL} shrink-0 bg-white text-[#1B1F1D] hover:bg-[#1B1F1D] hover:text-white focus-visible:outline-current`}>{cta}</Link>
    </section>
  );
}
