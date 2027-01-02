export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Clock, MessageCircleHeart, Users } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import Choices, { type Choice } from "@/components/listsida/Choices";
import ListPage from "@/components/listsida/ListPage";
import MoreCards from "@/components/listsida/MoreCards";
import { GRID } from "@/components/listsida/styles";
import TaskCard from "@/components/listsida/TaskCard";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import ListCard from "@/components/projektlista/ListCard";
import { borrowPageOpen } from "@/lib/borrowOpen";
import { loadDreamCards, loadDreamRows } from "@/lib/dreamList";
import { chosen, hasWayIn, parseGoal, parseNeedChoice, parsePhase, parseSort, sorted, usefulChoices } from "@/lib/dreamListRules";
import { firstTaskChoices, parseFirstTaskFilters, searchFirstTasks, type FirstTaskSort } from "@/lib/firstTasks";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import { REALIZE, REALIZE_DREAM, REALIZE_PROJECTS } from "@/lib/siteSections";
import { matchProfile, reasonFor } from "@/lib/taskMatch";
import DreamStart from "../projects/new/DreamStart";

// Förverkliga (Niklas 2027-01-02, #1117): one way in for everyone. Most who
// come want to help and have no dream of their own, so the tasks are open from
// the start. Which of the three, and every choice, stands in the address.

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Realize" });
  return buildMetadata({ locale, path: REALIZE, title: t("title"), description: t("intro") });
}

const display = newHomeDisplayFont.className;
const LINK = "font-semibold text-[#9A3300] underline underline-offset-4";
const STEP = 12;
const MOST = 240;
// With this few to look through, more choices than the time are in the way.
const MANY = 12;
type Search = Record<string, string | string[] | undefined>;

export default async function RealizePage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> }) {
  const [{ locale }, sp] = await Promise.all([params, searchParams]);
  const way = sp.val === "projekt" ? "projects" : sp.val === "drom" ? "dream" : "tasks";
  const [t, tasks, { rows }] = await Promise.all([getTranslations("Realize"), firstTaskChoices(), loadDreamRows({}, locale)]);
  const projects = rows.filter(hasWayIn).length;
  const quarter = tasks.times[0] === "MIN15";

  const ways = [
    { key: "tasks", href: REALIZE, icon: Clock, note: t(quarter ? "ways.tasks.noteQuarter" : "ways.tasks.note", { count: tasks.total }) },
    { key: "projects", href: REALIZE_PROJECTS, icon: Users, note: t("ways.projects.note", { count: projects }) },
    { key: "dream", href: REALIZE_DREAM, icon: MessageCircleHeart, note: t("ways.dream.note") },
  ] as const;

  const top = (
    <header className="flex flex-col overflow-hidden rounded-[24px] bg-[#E25600] text-white lg:min-h-[290px] lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col justify-center p-5 pb-2 sm:p-8 lg:p-10">
        <h1 className={`${display} text-balance text-[30px] font-extrabold leading-[1.03] tracking-tight sm:text-[54px]`}>{t("title")}</h1>
        <p className="mt-2 max-w-[46ch] text-base leading-relaxed sm:mt-3 sm:text-lg">{t("intro")}</p>
      </div>
      {/* All four together, never one alone. */}
      <div aria-hidden className="relative flex shrink-0 items-center justify-center overflow-hidden h-[104px] sm:h-[190px] lg:h-auto lg:w-[470px] xl:w-[560px]">
        <span className="absolute left-1/2 top-0 aspect-square w-[130%] -translate-x-1/2 rounded-full bg-[#FFE9D6] lg:-top-[22%] lg:left-0 lg:w-[112%] lg:translate-x-0" />
        <img src={`/img/home/vandrarna-berget-${locale === "en" ? "en" : "sv"}.webp`} alt="" width={1638} height={1001} className="relative h-[92px] w-auto select-none pt-1.5 sm:h-[178px] lg:ml-8 lg:h-auto lg:w-[400px] lg:pt-0 xl:w-[470px]" />
      </div>
    </header>
  );

  return (
    <ListPage value="dream" base={REALIZE} params={{}} heading="" body="" tabs={false} header={top}>
      <nav aria-label={t("waysLabel")} className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-3.5">
        {ways.map(({ key, href, icon: Icon, note }) => (
          <Link key={key} href={href} scroll={false} aria-current={way === key ? "true" : undefined} className={`flex min-w-0 flex-col gap-1.5 rounded-[18px] border-2 p-3 transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-4 ${way === key ? "border-[#B84300] bg-[#FFF1E5]" : "border-[#DEE1DD] bg-white hover:border-[#E25600]"}`}>
            <Icon className="h-6 w-6 shrink-0 text-[#B84300] sm:h-8 sm:w-8" aria-hidden />
            <span className="min-w-0">
              <span className={`${display} block hyphens-auto text-[17px] font-bold leading-tight sm:text-[22px]`}>{t(`ways.${key}.title`)}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-[#4A514D] sm:text-base">{note}</span>
            </span>
          </Link>
        ))}
      </nav>
      {way === "tasks" && <Tasks sp={sp} choices={tasks} projects={projects} />}
      {way === "projects" && <Projects sp={sp} locale={locale} />}
      {way === "dream" && (
        <section className="mt-6 rounded-[24px] bg-[#FFF1E5] px-1 pt-2 sm:mt-8">
          <DreamStart locale={locale} query={{}} embedded />
          {borrowPageOpen() && <p className="-mt-8 pb-8 text-center text-base">{t("noDream")} <Link href="/lana-en-ide" className={LINK}>{t("borrow")}</Link></p>}
        </section>
      )}
    </ListPage>
  );
}

const shownCount = (sp: Search) => Math.min(Math.max(STEP, parseInt(typeof sp.visa === "string" ? sp.visa : "") || STEP), MOST);
const word = (sp: Search) => (typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "") || undefined;

async function Tasks({ sp, choices, projects }: { sp: Search; choices: Awaited<ReturnType<typeof firstTaskChoices>>; projects: number }) {
  const f = parseFirstTaskFilters(sp);
  const sort: FirstTaskSort = sp.sort === "new" || sp.sort === "alpha" ? sp.sort : "quick";
  const visa = shownCount(sp);
  const session = await auth();
  const userId = session?.user?.id ?? null;
  const [t, tSdg, { total, items }, profile] = await Promise.all([
    getTranslations("Realize"),
    getTranslations("Sdg"),
    searchFirstTasks(f, { take: visa, sort }),
    userId ? matchProfile(userId) : Promise.resolve(null),
  ]);
  const params: ListParams = { ...Object.fromEntries((["q", "sdg", "form", "phase", "time", "place"] as const).map((k) => [k, f[k] === null ? undefined : String(f[k])])), sort: sort === "quick" ? undefined : sort };
  const has = (...times: string[]) => choices.times.some((x) => times.includes(x));
  const times = [
    ...(has("MIN15") || f.time === "quarter" ? ["quarter"] : []),
    ...(has("MIN30") || f.time === "half" ? ["half"] : []),
    ...(has("HOUR1") || f.time === "short" ? ["short"] : []),
    ...(has("RECURRING") || f.time === "recurring" ? ["recurring"] : []),
  ] as ("quarter" | "half" | "short" | "recurring")[];
  // True only while nothing else narrows the list.
  const counted = choices.total <= MANY && !(["q", "sdg", "form", "phase", "place"] as const).some((k) => f[k] !== null);
  const controls: Choice[] = [
    { key: "time", label: t("time.label"), options: times.map((x) => ({ value: x, label: counted ? t("withCount", { label: t(`time.${x}`), count: choices.counts[x] }) : t(`time.${x}`) })) },
    ...((choices.remote && choices.onsite) || f.place ? [{ key: "place", label: t("place.label"), options: (["remote", "onsite"] as const).map((x) => ({ value: x, label: t(`place.${x}`) })) }] : []),
    ...((choices.total > MANY && choices.goals.length > 1) || f.sdg ? [{ key: "sdg", label: t("goal"), options: [...new Set([...choices.goals, ...(f.sdg ? [f.sdg] : [])])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n}. ${tSdg(`sdg${n}`)}` })) }] : []),
  ].filter((c) => c.options.length);

  return (
    <section aria-label={t("ways.tasks.title")}>
      <Choices base={REALIZE} params={params} search={t("searchTasks")} choices={controls} count={t("taskCount", { count: total })} sort={{ key: "sort", label: t("showFirst"), options: (["quick", "new", "alpha"] as const).map((x) => ({ value: x, label: t(`sort.${x}`) })) }} />
      {items.length ? <ul className={GRID}>{items.map((task) => <li key={task.id}><TaskCard value="dream" task={task} reason={reasonFor(profile, task, userId)} /></li>)}</ul> : <Nothing clear={REALIZE} any={choices.total > 0} none={t("noTasks")} empty={null} />}
      <MoreCards href={total > visa && visa < MOST ? listUrl(REALIZE, params, { visa: String(visa + STEP) }) : null} from={visa} />
      {total <= STEP && projects > 0 && (
        <p className="mt-10 text-lg">{t("noneFits")} <Link href={REALIZE_PROJECTS} scroll={false} className={LINK}>{t("toProjects")}</Link></p>
      )}
    </section>
  );
}

async function Projects({ sp, locale }: { sp: Search; locale: Locale }) {
  const q = word(sp);
  const f = { behov: parseNeedChoice(sp.behov), phase: parsePhase(sp.phase), sdg: parseGoal(sp.sdg) };
  const sort = parseSort(sp.sort);
  const visa = shownCount(sp);
  const [t, tPhase, tSdg, all] = await Promise.all([getTranslations("Realize"), getTranslations("ProjectPhase"), getTranslations("Sdg"), loadDreamRows({ q }, locale)]);
  // Only those with a real way in (Codex, 2027-01-02): all the others are on Upptäck.
  const rows = all.rows.filter(hasWayIn);
  const found = sorted(chosen(rows, f), sort, locale);
  const cards = await loadDreamCards(found.slice(0, visa), locale, f.behov);
  const useful = usefulChoices(q ? (await loadDreamRows({}, locale)).rows.filter(hasWayIn) : rows);
  const keep: ListParams = { val: "projekt" };
  const params: ListParams = { ...keep, q, behov: f.behov, phase: f.phase, sdg: f.sdg ? String(f.sdg) : undefined, sort: sort === "need" ? undefined : sort };
  const needs = [...useful.needs, ...(f.behov && !(useful.needs as string[]).includes(f.behov) ? [f.behov] : [])];
  const controls: Choice[] = [
    { key: "behov", label: t("need.label"), options: needs.map((x) => ({ value: x, label: t(`need.${x}`) })) },
    { key: "phase", label: t("phase"), options: useful.phases.map((x) => ({ value: x, label: tPhase(x) })) },
    { key: "sdg", label: t("goal"), options: useful.goals.map((n) => ({ value: String(n), label: `${n}. ${tSdg(`sdg${n}`)}` })) },
  ].filter((c) => c.options.length > 1 || params[c.key]);

  return (
    <section aria-label={t("ways.projects.title")}>
      <Choices base={REALIZE} params={params} keep={keep} search={t("searchProjects")} choices={controls} count={t("projectCount", { count: found.length })} sort={{ key: "sort", label: t("showFirst"), options: (["need", "far", "new", "alpha"] as const).map((x) => ({ value: x, label: t(`sort.${x}`) })) }} />
      {cards.length ? <ul className={GRID}>{cards.map((c, i) => c.kind === "project" && <li key={c.id}><ListCard index={i} project={c.project} /></li>)}</ul> : <Nothing clear={REALIZE_PROJECTS} any={!!q || rows.length > 0} none={t("noProjects")} empty={<Link href="/projects" className={LINK}>{t("toDreams")}</Link>} />}
      <MoreCards href={found.length > visa && visa < MOST ? listUrl(REALIZE, params, { visa: String(visa + STEP) }) : null} from={visa} />
    </section>
  );
}

// `any`: there is something when nothing is chosen. `empty`: the way on when there isn't.
async function Nothing({ clear, any, none, empty }: { clear: string; any: boolean; none: string; empty: ReactNode }) {
  const t = await getTranslations("Realize");
  return (
    <p className="rounded-[24px] bg-[#FFF1E5] px-6 py-12 text-center text-lg">
      {any ? t("nothing") : none} {any ? <Link href={clear} scroll={false} className={LINK}>{t("showAll")}</Link> : empty}
    </p>
  );
}
