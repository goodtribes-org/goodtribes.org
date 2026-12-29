import { getTranslations } from "next-intl/server";
import type { FounderVeto, ImpactReport, ProjectPhase } from "@prisma/client";
import { ArrowRight, Check, Flag, Footprints, Lightbulb, Pencil, Plus } from "lucide-react";
import OwnershipBanner from "@/components/OwnershipBanner";
import ProjectNeedList, { type PublicNeed } from "@/components/ProjectNeedList";
import { SdgIcon } from "@/components/SdgIcon";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { Link } from "@/i18n/navigation";
import type { OpenFirstTask } from "@/lib/firstTasks";
import { groupReportsByKind, safeExternalUrl } from "@/lib/impactReports";
import type { PhaseStep } from "@/lib/phaseProgress";
import { DISPLAY_PHASES, getNextPhase, phaseIndex } from "@/lib/projectPhase";
import { figureLabel, headlineFigure, pickFigures } from "@/lib/resultFigures";
import { SDG_UN_URLS, sdgLabelsFor } from "@/lib/sdg";
import FirstTasksPanel from "../FirstTasksPanel";
import NowLine from "../NowLine";
import { BOX, DISPLAY } from "../pageStyle";
import FirstPageTop, { type TopPerson } from "./FirstPageTop";
import Print from "./Print";

// The project's first page in its one frame (#1073, Niklas 2026-12-29): one
// single surface instead of boxes. The picture and the name, what I can do
// now, the story, what has come of it, and where we are going; beside it who
// we are and how to come along. Everything is the project's own: a part it
// has nothing for isn't there for a visitor, and the team gets a button.
const H2 = `${DISPLAY} text-balance text-[30px] font-semibold leading-[1.08] tracking-[-.01em] text-dark-slate sm:text-[34px]`;
const H3 = `${DISPLAY} text-[23px] font-semibold leading-tight tracking-[-.01em] text-dark-slate`;
const TOP = "flex items-center gap-2 text-[15px] font-semibold text-[var(--c)]";
const PART = "px-5 pt-11 sm:px-10 sm:pt-14";
const MORE = "inline-flex min-h-11 items-center text-base font-semibold text-dark-slate underline underline-offset-4";
const EDIT = "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-dashed border-dark-slate/50 bg-white px-4 text-[15px] font-semibold text-dark-slate hover:bg-[var(--t)]";
const ROWS = "divide-y divide-dark-slate/15 border-y border-dark-slate/15";

export type FirstPageProps = {
  slug: string;
  locale: string;
  userId: string | null;
  viewer: { lead: boolean; member: boolean };
  project: { title: string; lang: string | undefined; summary: string | null; imageUrl: string | null; slogan: string | null; phase: ProjectPhase; sdgGoals: number[]; founderVeto: FounderVeto; contentLocale: string; vision: string | null };
  /** Without a picture the founder's own words take its place. */
  words: { text: string; by: string | null } | null;
  badge: "leader" | "new" | null;
  people: TopPerson[];
  /** Whoever leads it has let it go: how to take it on, or how it goes. */
  takeOver: { expressed: boolean; dream: boolean } | null;
  actions: React.ReactNode;
  notices: React.ReactNode;
  story: React.ReactNode;
  /** Nothing told yet: only the team is told so. */
  untold: boolean;
  storyActions: React.ReactNode;
  faqs: { id: string; question: string; answer: string }[];
  reports: ImpactReport[];
  steps: PhaseStep[];
  news: React.ReactNode;
  after: React.ReactNode;
  tasks: OpenFirstTask[];
  /** The task that already stands in the line of what I can do now. */
  taskInLine: string | null;
  needs: { skills: PublicNeed[]; things: { id: string; title: string }[]; money: React.ReactNode };
  events: { id: string; title: string; day: string }[];
  beside: React.ReactNode;
};

export default async function FirstPage(p: FirstPageProps) {
  const { slug, locale, userId, viewer, project } = p;
  const [t, tPage, tPhase, tVeto] = await Promise.all([getTranslations("OnePlace"), getTranslations("ProjectDetailPage"), getTranslations("ProjectPhase"), getTranslations("FounderVeto")]);
  const base = `/projects/${slug}`;
  const { delivered, supportReceived } = groupReportsByKind(p.reports);
  const step = phaseIndex(project.phase);
  const next = getNextPhase(project.phase);
  const visitor = !viewer.member && !viewer.lead;
  const silent = p.untold && visitor;
  const faces = p.people.slice(0, 3);

  return (
    <>
      {/* Next only scrolls up for a page whose top is out of sight (#998). */}
      <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-px w-px" />
      <div data-first-page className={`${BOX} relative overflow-hidden pb-11`}>
        <FirstPageTop slug={slug} project={project} words={p.words} badge={p.badge} lead={viewer.lead}>{p.actions}</FirstPageTop>
        <div className="px-5 sm:px-10"><NowLine slug={slug} userId={userId} plain /></div>
        {p.notices}

        <section className={PART} id="berattelsen">
          {(!silent || p.faqs.length > 0) && <p className={TOP}><Lightbulb className="h-5 w-5" aria-hidden />{silent ? tPage("faqBoxHeading") : t("first.dream")}</p>}
          <div className={`mt-4 grid gap-x-12 gap-y-8 ${p.faqs.length > 0 && !silent ? "md:grid-cols-2" : "max-w-[44em]"}`}>
            {!silent && <div className="min-w-0 space-y-7">{p.story}</div>}
            {p.faqs.length > 0 && (
              <div>
                {p.faqs.map((f) => (
                  <details key={f.id} className="group border-b border-dark-slate/20 first:border-t">
                    <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-2 text-[17px] font-semibold leading-snug text-dark-slate [&::-webkit-details-marker]:hidden">{f.question}<Plus className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden /></summary>
                    <p className="whitespace-pre-line break-words pb-4 text-base leading-relaxed text-dark-slate">{f.answer}</p>
                  </details>
                ))}
                <Link href={`${base}/faq`} className={`${MORE} mt-2`}>{tPage("askUs")}</Link>
              </div>
            )}
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-3">{p.storyActions}</div>
        </section>

        {delivered.length > 0 ? <Results delivered={delivered} support={supportReceived} locale={locale} /> : <Steps slug={slug} steps={p.steps} />}
        {p.news && <section className={`${PART} grid gap-x-12 gap-y-8 sm:grid-cols-2`}>{p.news}</section>}
        <div data-plain-parts className="[&>section]:!rounded-none [&>section]:!border-0 [&>section]:!bg-transparent [&>section]:!px-5 [&>section]:!pb-0 [&>section]:!pt-11 [&>section]:!shadow-none sm:[&>section]:!px-10">{p.after}</div>

        <WorkspaceAside title={t("overview")} orInline>
          <div data-first-aside className="px-5 pt-14 sm:px-10" style={{ containerType: "inline-size" }}>
            <div data-who>
              {faces.length > 0 && (
                <ul className="flex max-w-[540px] gap-3 pt-3">
                  {faces.map((x, i) => (
                    <li key={x.id} className={`min-w-0 max-w-[170px] flex-1 ${i === 2 ? "max-[480px]:hidden @max-[420px]:hidden" : ""}`}><Print person={x} at={i} /></li>
                  ))}
                  {!viewer.member && (
                    <li className="min-w-0 max-w-[170px] flex-1"><Place href={`${base}#ga-med`} title={t("first.you")} text={t("first.youText")} /></li>
                  )}
                  {viewer.lead && viewer.member && (
                    <li className="min-w-0 max-w-[170px] flex-1"><Place href={`${base}/teamet`} title={t("first.invite")} text={t("first.inviteText")} /></li>
                  )}
                </ul>
              )}
              <div>
                {p.takeOver ? (
                  <OwnershipBanner slug={slug} isFounder={viewer.lead} userId={userId} alreadyExpressedInterest={p.takeOver.expressed} dream={p.takeOver.dream} plain />
                ) : (
                  <>
                    <h3 className={H3}>{t(visitor ? "first.joinTitle" : "who")}</h3>
                    <p className="mt-1.5 text-[17px] leading-snug text-dark-slate" data-founder-veto={project.founderVeto}>{tVeto(`decide.${project.founderVeto}`)}</p>
                  </>
                )}
                <Link href={`${base}/teamet`} className={`${MORE} mt-2`}>{t("first.meet", { count: p.people.length })}</Link>
              </div>
            </div>

            <div data-aside-flow className="mt-9 [&>section]:mb-9">
              {(p.tasks.length > 0 || visitor) && (
                <section id="stod" className="scroll-mt-28">
                  <h3 className={H3}>{t("first.moreWays")}</h3>
                  <p className="mt-1 text-base leading-snug text-dark-slate/85">{p.tasks.length > 0 ? t("first.moreWaysText") : tPage("supportEmpty")}</p>
                  <FirstTasksPanel tasks={p.tasks} slug={slug} projectTitle={project.title} userId={userId} textLang={project.contentLocale || "sv"} rows={{ without: p.taskInLine }} />
                  <Link href={`${base}/stod`} className="flex min-h-[52px] items-center gap-3 border-b border-dark-slate/15 py-2 text-base font-semibold text-dark-slate hover:underline"><span className="flex-1">{tPage("allSupport")}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></Link>
                </section>
              )}
              {p.needs.skills.length > 0 && <section><h3 className={H3}>{tPage("seekingHeading")}</h3><ProjectNeedList needs={p.needs.skills} /></section>}
              {p.needs.things.length > 0 && (
                <section>
                  <h3 className={H3}>{t("first.things")}</h3>
                  <ul className={`mt-3 ${ROWS}`}>
                    {p.needs.things.map((r) => <li key={r.id}><Link href={`${base}/stod#resurs-${r.id}`} className="flex min-h-[56px] items-center gap-3 py-2 text-base font-semibold leading-snug text-dark-slate hover:underline"><span className="min-w-0 flex-1 break-words">{r.title}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></Link></li>)}
                  </ul>
                </section>
              )}
              {p.needs.money}
              <section>
                <h3 className={H3}>{t("first.where")}</h3>
                <ol className="mt-3 flex gap-1.5">{DISPLAY_PHASES.map((x, i) => <li key={x.value} aria-current={i === step ? "step" : undefined} className={`h-2.5 flex-1 rounded-full ${i < step ? "bg-[var(--c)]" : i === step ? "bg-[#E25600]" : "bg-dark-slate/15"}`}><span className="sr-only">{tPhase(x.value)}</span></li>)}</ol>
                <p className="mt-2 text-base text-dark-slate">{t.rich("first.whereText", { phase: tPhase(project.phase), at: step + 1, of: DISPLAY_PHASES.length, b: (c) => <b>{c}</b> })} <Link href={`${base}/arbetsyta`} className="font-semibold underline underline-offset-4">{t("first.whole")}</Link></p>
              </section>
              {project.sdgGoals.length > 0 && (
                <section>
                  <h3 className={H3}>{tPage("goalsHeading")}</h3>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {project.sdgGoals.map((n) => <li key={n}><a href={SDG_UN_URLS[n] ?? "https://www.un.org/sustainabledevelopment/sustainable-development-goals/"} target="_blank" rel="noopener noreferrer" aria-label={sdgLabelsFor(locale)[n]} title={sdgLabelsFor(locale)[n]} className="block"><SdgIcon n={n} size={56} /></a></li>)}
                  </ul>
                </section>
              )}
              {p.events.length > 0 && (
                <section>
                  <h3 className={H3}>{t("coming")}</h3>
                  <ul className="mt-2">{p.events.map((e) => <li key={e.id}><Link href={`${base}/calendar`} className="flex min-h-11 items-center gap-3 text-base leading-snug text-dark-slate hover:underline"><span className="w-14 shrink-0 font-semibold">{e.day}</span><span className="min-w-0 break-words">{e.title}</span></Link></li>)}</ul>
                </section>
              )}
              {/* Said once: beside the take-over question there is no room for it above. */}
              {p.takeOver && <section><h3 className={H3}>{tPage("decideHeading")}</h3><p className="mt-1 text-base leading-snug text-dark-slate" data-founder-veto={project.founderVeto}>{tVeto(`decide.${project.founderVeto}`)}</p></section>}
              {p.beside}
              {p.faqs.length === 0 && <section><h3 className={H3}>{tPage("faqBoxHeading")}</h3><Link href={`${base}/faq`} className={MORE}>{tPage("askUs")}</Link></section>}
            </div>
          </div>
        </WorkspaceAside>

        {(project.vision || viewer.lead) && (
          <section className="relative -mb-11 mt-6 px-5 pb-40 pt-14 sm:px-10 sm:pb-52">
            <span aria-hidden className="absolute inset-0 bg-[url(/img/home/berget-1920.webp)] bg-cover bg-[position:70%_90%] [mask-image:linear-gradient(transparent_8%,#000_70%)]" />
            <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,#fff_25%,transparent_75%)] [mask-image:linear-gradient(#000_45%,transparent_78%)] max-sm:bg-[linear-gradient(#fff,#fff)]" />
            <div className="relative max-w-[500px]">
              {next && <p className={TOP}><Flag className="h-5 w-5" aria-hidden />{t("first.nextPhase", { phase: tPhase(next) })}</p>}
              <h2 className={`${H2} mt-1.5`}>{t("first.ahead")}</h2>
              {project.vision
                ? <p lang={project.contentLocale} className="mt-2 whitespace-pre-line break-words text-[18px] leading-[1.5] text-dark-slate">{project.vision}</p>
                : <p className="mt-2 text-[17px] leading-snug text-dark-slate">{t("first.aheadEmpty")}</p>}
              {viewer.lead && <Link href={`${base}/edit#vision`} className={`${EDIT} mt-4`}><Pencil className="h-4 w-4" aria-hidden />{t(project.vision ? "first.edit" : "first.aheadWrite")}</Link>}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/** An empty place in the row of pictures. */
function Place({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link href={href} className="flex h-full min-h-[108px] rotate-2 flex-col items-center justify-center rounded-[3px] border-[3px] border-dashed border-[var(--c)] bg-[#FFFDF6] p-1.5 text-center text-dark-slate hover:bg-white">
      <Print.Hand className="text-[28px] leading-none @min-[420px]:text-[34px]">{title}</Print.Hand>
      <span className="mt-1.5 text-[14px] leading-tight">{text}</span>
    </Link>
  );
}

// What GoodTribes has reviewed, one figure at a time and never added up
// (lib/impactReports.ts). Money that came in is kept apart from what came of it.
async function Results({ delivered, support, locale }: { delivered: ImpactReport[]; support: ImpactReport[]; locale: string }) {
  const [t, tVer] = await Promise.all([getTranslations("OnePlace.first"), getTranslations("VerifiedImpactPanel")]);
  // Totals first, never by size: the units differ. A period is in the list below.
  const order = [...delivered].sort((a, b) => Number(b.isCumulative) - Number(a.isCumulative) || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  const [big, ...more] = pickFigures(order, 4);
  const figure = (r: ImpactReport) => headlineFigure(r.metricValue, r.valueQualifier, locale, tVer("qualifier.APPROXIMATE"));
  const row = (r: ImpactReport) => {
    const evidence = safeExternalUrl(r.evidenceUrl);
    const facts = [r.sourceName, r.isCumulative ? tVer("cumulativeNote") : null, r.verifiedAt ? tVer("verifiedOn", { date: r.verifiedAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" }) }) : null].filter(Boolean);
    return (
      <li key={r.id} className="py-4 text-base leading-relaxed text-dark-slate">
        <b>{figure(r)}{r.metricUnit ? ` ${r.metricUnit}` : ""}.</b> {r.metricDescription}
        <span className="block text-[15px] text-dark-slate/80">{facts.join(" · ").replace(/^./, (c) => c.toUpperCase())}{evidence && <> <a href={evidence} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold underline underline-offset-4">{tVer("evidenceLink")}</a></>}</span>
      </li>
    );
  };
  return (
    <section className={`${PART} text-dark-slate`} aria-label={t("results")}>
      <p className={TOP}><Footprints className="h-5 w-5" aria-hidden />{t("results")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-x-7 gap-y-3">
        <p className={`${DISPLAY} whitespace-nowrap text-[clamp(54px,17vw,84px)] font-bold leading-[.86] tracking-[-.03em] text-[var(--c)] lg:text-[clamp(72px,7vw,116px)]`}>{figure(big)}</p>
        <p className={`${DISPLAY} max-w-[15em] flex-[1_1_240px] text-[23px] font-semibold leading-[1.12]`}>{figureLabel(big.metricUnit, big.metricDescription)}</p>
      </div>
      {more.length > 0 && <dl className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-3">{more.map((r) => <div key={r.id} className="flex flex-col"><dt className="order-2 mt-1.5 text-base leading-snug">{figureLabel(r.metricUnit, r.metricDescription)}</dt><dd className={`${DISPLAY} order-1 text-[25px] font-semibold leading-none`}>{figure(r)}</dd></div>)}</dl>}
      <details className="mt-6">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-base font-semibold underline underline-offset-4 [&::-webkit-details-marker]:hidden">{t("howCounted")}</summary>
        <p className="mt-1 text-base">{tVer("subtitle")}</p>
        <ul className={`mt-3 ${ROWS}`}>{order.map(row)}</ul>
        {support.length > 0 && <><h3 className={`${H3} mt-7`}>{tVer("supportHeading")}</h3><ul className={`mt-3 ${ROWS}`}>{support.map(row)}</ul></>}
      </details>
    </section>
  );
}

// Before there is a result: what we do now, with what was done last and what comes after.
async function Steps({ slug, steps }: { slug: string; steps: PhaseStep[] }) {
  const at = steps.findIndex((s) => !s.done);
  if (at < 0) return null;
  const [t, tStep] = await Promise.all([getTranslations("OnePlace.first"), getTranslations("ProjectPhaseChecklist")]);
  const from = Math.max(0, Math.min(at - 1, steps.length - 3));
  const shown = steps.slice(from, from + 3);
  return (
    <section className={PART}>
      <p className={TOP}><Footprints className="h-5 w-5" aria-hidden />{t("onTheWay")}</p>
      <h2 className={`${H2} mt-2`}>{t("steps")}</h2>
      <ol className="mt-7 grid gap-x-8 gap-y-7 sm:grid-cols-3">
        {shown.map((s, i) => {
          const now = from + i === at;
          return (
            <li key={s.key} aria-current={now ? "step" : undefined} className="relative text-dark-slate max-sm:min-h-11 max-sm:pl-14">
              {i < shown.length - 1 && <span aria-hidden className={`absolute max-sm:-bottom-6 max-sm:left-[21px] max-sm:top-12 max-sm:border-l-[3px] sm:-right-7 sm:left-14 sm:top-[21px] sm:border-t-[3px] ${s.done ? "border-solid border-[var(--c)]" : "border-dashed border-dark-slate/25"}`} />}
              <span className={`${DISPLAY} grid h-11 w-11 place-items-center rounded-full text-lg font-bold max-sm:absolute max-sm:left-0 max-sm:top-0 ${s.done ? "bg-[var(--c)] text-white" : now ? "bg-[#D14F00] text-white" : "border-2 border-dashed border-dark-slate/40"}`}>{s.done ? <Check className="h-5 w-5" aria-hidden /> : from + i + 1}</span>
              <span className={`${DISPLAY} block break-words text-[20px] font-semibold leading-tight sm:mt-3`}>{tStep(s.key)}</span>
              <span className="mt-1 block text-base leading-snug">{t(s.done ? "stepDone" : now ? "stepNow" : "stepLater")}</span>
            </li>
          );
        })}
      </ol>
      <Link href={`/projects/${slug}/arbetsyta`} className={`${MORE} mt-5`}>{t("whole")}</Link>
    </section>
  );
}
