import type { ReactNode } from "react";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Building2, CircleCheckBig, CircleHelp, Sprout } from "lucide-react";
import { VALUES, type ValueKey } from "@/components/ny-startsida/values";
import { loadDreamRows } from "@/lib/dreamList";
import type { ListParams } from "@/lib/listUrl";
import { DISCOVER_TABS, type DiscoverKey } from "@/lib/siteSections";
import { ListFrame } from "./ListPage";
import SearchBox from "./SearchBox";
import Top from "./Top";
import Ways from "./Ways";

const ICONS = { dreams: Sprout, challenges: CircleHelp, orgs: Building2, finished: CircleCheckBig };

// The four pages of Upptäck (#1119), built like Förverkliga: the top, the
// four as boxes, the search and then the page's own. All are green, as
// the word in the menu; each keeps its own hiker.
export default async function DiscoverPage({ here, locale, person, heading, intro, base, params = {}, searchLabel, beside, children }: {
  here: DiscoverKey;
  locale: Locale;
  person: ValueKey;
  heading: string;
  intro: string;
  base: string;
  params?: ListParams;
  searchLabel?: string;
  /** Beside the search box. */
  beside?: ReactNode;
  children: ReactNode;
}) {
  const [t, tNav, { rows }] = await Promise.all([getTranslations({ locale, namespace: "DiscoverTabs" }), getTranslations({ locale, namespace: "Nav" }), loadDreamRows({}, locale)]);
  const ways = DISCOVER_TABS.map(({ key, href, labelKey }) => ({ key, href, icon: ICONS[key], title: t(labelKey), note: key === "dreams" ? t("notes.dreams", { count: rows.length }) : t(`notes.${key}`) }));
  return (
    <ListFrame>
      <Top title={heading} intro={intro} bg={VALUES.live.bg} tint={VALUES.live.tint} image={VALUES[person].person} />
      <Ways label={tNav("discover")} color="green" ways={ways} here={here} current="page" />
      {searchLabel && (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1.5">
          <div className="flex w-full md:w-[420px]"><SearchBox key={params.q ?? ""} base={base} params={params} label={searchLabel} /></div>
          {beside}
        </div>
      )}
      {children}
    </ListFrame>
  );
}
