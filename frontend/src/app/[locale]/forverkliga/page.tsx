export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Clock, MessageCircleHeart, Users } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import Choices, { type Choice } from "@/components/listsida/Choices";
import { ListFrame } from "@/components/listsida/ListPage";
import MoreCards from "@/components/listsida/MoreCards";
import { GRID } from "@/components/listsida/styles";
import TaskCard from "@/components/listsida/TaskCard";
import Top from "@/components/listsida/Top";
import Ways from "@/components/listsida/Ways";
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
    { key: "tasks", href: REALIZE, icon: Clock, title: t("ways.tasks.title"), note: t(quarter ? "ways.tasks.noteQuarter" : "ways.tasks.note", { count: tasks.total }) },
    { key: "projects", href: REALIZE_PROJECTS, icon: Users, title: t("ways.projects.title"), note: t("ways.projects.note", { count: projects }) },
    { key: "dream", href: REALIZE_DREAM, icon: MessageCircleHeart, title: t("ways.dream.title"), note: t("ways.dream.note") },
  ];

  return (
    <ListFrame>
      {/* All four together, never one alone. */}
      <Top group title={t("title")} intro={t("intro")} bg="bg-[#E25600]" tint="#FFE9D6" image={`/img/home/vandrarna-berget-${locale === "en" ? "en" : "sv"}.webp`} />
      <Ways label={t("waysLabel")} color="orange" ways={ways} here={way} current="true" />
      {way === "tasks" && <Tasks sp={sp} choices={tasks} projects={projects} />}
      {way === "projects" && <Projects sp={sp} locale={locale} />}
      {way === "dream" && (
        <section className="mt-6 rounded-[24px] bg-[#FFF1E5] px-1 pt-2 sm:mt-8">
          <DreamStart locale={locale} query={{}} embedded />
          {borrowPageOpen() && <p className="-mt-8 pb-8 text-center text-base">{t("noDream")} <Link href="/lana-en-ide" className={LINK}>{t("borrow")}</Link></p>}
        </section>
      )}
    </ListFrame>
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
