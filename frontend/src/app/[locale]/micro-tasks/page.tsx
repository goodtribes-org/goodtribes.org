export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import GoalSelect from "@/components/listsida/GoalSelect";
import ListPage, { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import TaskCard from "@/components/listsida/TaskCard";
import ListCard from "@/components/projektlista/ListCard";
import { CHIP_ROW, GRID, chip } from "@/components/listsida/styles";
import { firstTaskSdgs, parseFirstTaskFilters, searchFirstTasks } from "@/lib/firstTasks";
import { getCachedProjectsPage } from "@/lib/listCache";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import { matchProfile, reasonFor } from "@/lib/taskMatch";

// Few tasks: the projects looking for people follow, so nobody meets an empty page.
const FEW = 4;
const SHOWN_PROJECTS = 4;

/** Projects that fit the search and look for someone, else any that look for someone. */
async function projectsLookingForPeople(q: string | null, locale: Locale) {
  const find = async (word: string | undefined, need?: "any") => (await getCachedProjectsPage("trending", word, undefined, undefined, undefined, 1, locale, need)).projects.slice(0, SHOWN_PROJECTS);
  if (q) {
    const fits = await find(q, "any");
    if (fits.length) return fits;
    const about = await find(q);
    if (about.length) return about;
  }
  const looking = await find(undefined, "any");
  return looking.length ? looking : find(undefined);
}

// Första uppgifter (#279): every open first task across published projects.
// Filters live in the URL, so a filtered list can be shared; `form` and
// `phase` have no control any more but still work in old links.

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "FirstTasksDiscover" });
  return buildMetadata({ locale, path: "/micro-tasks", title: t("pageTitle"), description: t("pageDescription") });
}

const BASE = "/micro-tasks";
const PER_PAGE = 16;
const KEYS = ["q", "sdg", "form", "phase", "time", "place"] as const;
const CHOICES = [
  { key: "time", value: "quarter", label: "timeQuarter" },
  { key: "time", value: "short", label: "timeShort" },
  { key: "time", value: "recurring", label: "timeRecurring" },
  { key: "place", value: "remote", label: "placeRemote" },
  { key: "place", value: "onsite", label: "placeOnsite" },
] as const;

export default async function FirstTasksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = parseFirstTaskFilters(sp);
  const page = Math.max(1, parseInt(typeof sp.page === "string" ? sp.page : "1") || 1);
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const [t, { total, items }, goals, profile] = await Promise.all([
    getTranslations("FirstTasksDiscover"),
    searchFirstTasks(f, { take: PER_PAGE, skip: (page - 1) * PER_PAGE }),
    firstTaskSdgs(),
    userId ? matchProfile(userId) : Promise.resolve(null),
  ]);
  const projects = total <= FEW ? await projectsLookingForPeople(f.q, (await getLocale()) as Locale) : [];
  const params: ListParams = Object.fromEntries(KEYS.map((k) => [k, f[k] === null ? undefined : String(f[k])]));
  const filtered = KEYS.some((k) => f[k] !== null);

  return (
    <ListPage value="live" base={BASE} params={params} heading={t("heading")} body={t("intro")} searchLabel={t("searchLabel")}>
      <nav aria-label={t("choicesLabel")} className={CHIP_ROW}>
        <Link href={listUrl(BASE, params, { time: undefined, place: undefined })} aria-current={!f.time && !f.place ? "true" : undefined} className={chip("live", !f.time && !f.place)}>{t("allTasks")}</Link>
        {CHOICES.map(({ key, value, label }) => {
          const on = f[key] === value;
          return <Link key={value} href={listUrl(BASE, params, { [key]: on ? undefined : value })} aria-current={on ? "true" : undefined} className={chip("live", on)}>{t(label)}</Link>;
        })}
      </nav>
      <ListBar value="live" base={BASE} count={t("count", { count: total })} filtered={filtered}>
        <GoalSelect base={BASE} params={params} goals={f.sdg && !goals.includes(f.sdg) ? [...goals, f.sdg].sort((a, b) => a - b) : goals} />
      </ListBar>
      {items.length === 0 ? (
        <EmptyList value="live" person="live" heading={filtered ? t("emptyHeading") : t("emptyNoneHeading")} body={filtered ? t("empty") : t("emptyNone")} />
      ) : (
        <ul className={GRID}>
          {items.map((task) => <li key={task.id}><TaskCard task={task} reason={reasonFor(profile, task, userId)} /></li>)}
        </ul>
      )}
      <PageNumbers value="live" base={BASE} params={params} page={page} pages={Math.ceil(total / PER_PAGE)} />
      {projects.length > 0 && (
        <section aria-labelledby="projekt-som-soker" className="mt-14">
          <h2 id="projekt-som-soker" className={`${newHomeDisplayFont.className} text-3xl font-extrabold`}>{t("projectsHeading")}</h2>
          <p className="mb-6 mt-2 max-w-[60ch] text-lg">{t("projectsBody")}</p>
          <ul className={GRID}>
            {projects.map((p, i) => <li key={p.id}><ListCard index={i} project={{ ...p, people: new Set([p.ownerId, ...p.members.map((m) => m.userId)]).size }} /></li>)}
          </ul>
        </section>
      )}
      <ShareDream value="dream" heading={t("shareHeading")} body={t("shareBody")} cta={t("shareCta")} />
    </ListPage>
  );
}
