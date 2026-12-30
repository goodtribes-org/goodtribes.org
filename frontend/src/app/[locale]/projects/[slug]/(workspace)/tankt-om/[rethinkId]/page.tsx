export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { DISPLAY, LEAD, LIGHT, MAIN, TITLE } from "@/components/resan/styles";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { workReader } from "@/lib/openWork";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { firstTries, rethinkShares } from "@/lib/rethinkRules";
import { loadRethinks, mayRethink } from "@/lib/rethinks";
import FirstTries from "./FirstTries";
import ReadIt from "./ReadIt";
import RethinkStory, { BeforeAfter } from "../RethinkStory";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "Rethink" })]);
  return project ? { title: `${t("weRethought")}: ${project.title}`, robots: { index: false } } : {};
}

// One rethink (#1100): the story, the texts before and now, and for someone else in the team "Det stämmer".
export default async function RethinkOnePage({ params, searchParams }: { params: Promise<{ slug: string; locale: string; rethinkId: string }>; searchParams: Promise<{ ny?: string }> }) {
  const [{ slug, locale, rethinkId }, { ny }] = await Promise.all([params, searchParams]);
  await notFoundUnlessVisible(slug);
  const [session, project] = await Promise.all([auth(), prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true } })]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const reader = await workReader(project.id, userId);
  const [r] = await loadRethinks(project, userId, reader, rethinkId);
  if (!r) notFound();
  const [t, labels, lead, outside] = await Promise.all([getTranslations({ locale, namespace: "Rethink" }), getCanvasFieldLabels(locale), mayRethink(project.id, userId), workReader(project.id, null)]);
  const list = (names: string[], type: "conjunction" | "disjunction" = "conjunction") => new Intl.ListFormat(locale, { type }).format(names);
  const nameOf = (id: string) => (id === userId ? t("you") : (id === r.writtenBy.id ? r.writtenBy : r.insightBy).name ?? "?");
  const who = [...new Map([r.insightBy, r.writtenBy].map((p) => [p.id, p])).values()];
  const names = list(who.map((p) => p.name ?? "?"));
  const justNow = !!ny && r.writtenBy.id === userId;
  const waits = r.tokens > 0 && !r.read;
  const h2 = `${DISPLAY} mt-8 text-[23px] leading-tight`;
  return (
    <article className="max-w-[820px] pt-3 sm:px-2 sm:pt-5">
      <h1 className={TITLE}>{justNow ? t("newPath") : r.mine ? t("haveRethought", { names, count: who.length }) : t("weRethought")}</h1>
      <p className={LEAD}>{justNow ? t("newPathLead") : r.mine ? t("readLead") : `${r.at.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" })} · ${names}`}</p>
      {r.openQuestions > 0 && reader.inside && <p className="m-0 mt-4 text-[16px] text-dark-slate">{t("questions", { n: r.openQuestions })} <Link href={r.decisionHref} className="font-semibold text-[var(--c)] underline underline-offset-4">{t(r.writtenBy.id === userId ? "answer" : "seeQuestions")}</Link></p>}
      {justNow && (
        <>
          <p role="status" className="m-0 mt-5 rounded-2xl bg-[var(--t)] px-4 py-3 text-[16px] leading-relaxed text-dark-slate">{r.tokens === 0 ? t("noTokens") : r.readers.length ? t("asked", { names: list(r.readers), or: list(r.readers, "disjunction") }) : t("inviteToRead")}</p>
          {waits && !r.readers.length && <Link href={`/projects/${slug}/members#bjud-in`} className={`${LIGHT} mt-3`}>{t("invite")}</Link>}
          <h2 className={h2}>{t("tryFirst")}</h2>
          <FirstTries slug={slug} titles={firstTries(r.changes.map((c) => c.field)).map((k) => t(`try.${k}`))} />
          <Link href={`/projects/${slug}/arbetsyta`} className={`${LIGHT} mt-3`}>{t("seeJourney")}</Link>
        </>
      )}
      <RethinkStory believed={r.believed} learned={r.learned} how={r.how} changed={r.changes.map((c) => labels[c.field] ?? c.field)} />
      <BeforeAfter changes={r.changes} labels={labels} />
      {!justNow && <p className="m-0 mt-2 text-[16px] text-dark-slate/85">{t("oldCounts")}</p>}
      <h2 className={h2}>{r.tokens ? t("tokensHeading", { n: r.tokens }) : t("tokens")}</h2>
      {r.tokens > 0 ? (
        <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/10 p-0">
          {rethinkShares({ tokens: r.tokens, insightById: r.insightBy.id, writtenById: r.writtenBy.id }).map((s) => <li key={s.userId} className="flex justify-between gap-4 py-2.5 text-[16px] text-dark-slate"><span><b>{nameOf(s.userId)}</b> {t(`part.${s.part}`)}</span><b className="whitespace-nowrap">{s.tokens} TT</b></li>)}
        </ul>
      ) : <p className="m-0 mt-2 text-[16px] text-dark-slate/85">{t("noTokens")}</p>}
      {r.read && <p className="m-0 mt-2 text-[16px] text-dark-slate/85">{t("paid")}</p>}
      {waits && !r.mine && !justNow && <p className="m-0 mt-2 text-[16px] text-dark-slate/85">{reader.inside && r.readers.length ? t("waitsFor", { or: list(r.readers, "disjunction") }) : t("waitsForMore")}{reader.inside && !r.readers.length && lead && <> <Link href={`/projects/${slug}/members#bjud-in`} className="font-semibold text-[var(--c)] underline underline-offset-4">{t("invite")}</Link></>}</p>}
      {r.mine && userId && <ReadIt me={userId} open={outside.reads(r.at)} id={r.id} decisionHref={r.decisionHref} tokens={r.tokens} button={MAIN} />}
      {!justNow && <p className="m-0 mt-8"><Link href={`/projects/${slug}/arbetsyta`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t("toJourney")}</Link></p>}
    </article>
  );
}
