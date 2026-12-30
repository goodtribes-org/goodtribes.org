import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { addExpense, closeCampaign, createCampaign } from "@/app/[locale]/projects/[slug]/(workspace)/funding/actions";
import { DISPLAY, LIGHT, MAIN } from "@/components/resan/styles";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { isOpenCampaignType } from "@/lib/campaignTypes";
import { formatCurrency, suggestCurrencyForCountry } from "@/lib/currency";
import { campaignOver } from "@/lib/fundingRoomRules";
import { prisma } from "@/lib/prisma";
import { canViewDraft } from "@/lib/projectVisibility";
import { isStripeConfigured } from "@/lib/stripe";
import Give, { ConnectCards, type Tier } from "./Give";
import { HINT, INPUT, InlineTitle, LABEL, LINKED, Part, ROOM, RoomTop, SUMMARY } from "./parts";

const CURRENCIES = ["SEK", "EUR", "USD", "NOK", "DKK", "GBP", "CAD", "CHF"];

// Insamling in one place (#1073): the goal, what the money is for and how one
// gives in the middle; what has been given so far to the right. Who gave is
// the team's to read: Översikt promises everyone that we don't show it.
export default async function FundingRoom({ slug }: { slug: string }) {
  const [session, locale, t] = await Promise.all([auth(), getLocale(), getTranslations("OnePlace.money")]);
  const userId = session?.user?.id ?? null;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, title: true,
      milestones: { select: { id: true, title: true }, orderBy: { createdAt: "asc" } },
      recurringFundingSources: { where: { endedAt: null }, select: { id: true } },
      fundingCampaign: {
        include: {
          pledges: { where: { pledgeStatus: "confirmed" }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } }, rewardTier: { select: { title: true } } } },
          rewardTiers: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { pledges: true } } } },
          expenses: { orderBy: { date: "desc" }, include: { milestone: { select: { title: true } } } },
        },
      },
    },
  });
  if (!project) notFound();
  const [role, inside] = await Promise.all([userId ? getProjectRole(project.id, userId) : null, canViewDraft(project.id, userId)]);
  const lead = isLeadRole(role);
  const c = project.fundingCampaign;
  const lang = locale === "en" ? "en-GB" : "sv-SE";
  const day = (d: Date, timeZone = "Europe/Stockholm") => d.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone });
  const recurring = (project.recurringFundingSources.length > 0 || lead) && (
    <p className="m-0 mt-9 border-t border-dark-slate/15 pt-5 text-[16px]"><Link href={`/projects/${slug}/funding/recurring`} className={LINKED}>{t("toRecurring")}</Link></p>
  );

  if (!c) {
    const me = lead && userId ? await prisma.user.findUnique({ where: { id: userId }, select: { country: true } }) : null;
    return (
      <div className={ROOM}>
        <RoomTop title={t("funding")} lead={t("noFunding")} />
        {lead && (
          <details className="mt-6 border-t border-dark-slate/15 pt-4" data-start-funding>
            <summary className={SUMMARY}>{t("startFunding")}</summary>
            <form action={createCampaign.bind(null, project.id, slug)} className="mt-2 max-w-[640px] space-y-5">
              <label className={LABEL}>{t("fName")}<input name="title" required maxLength={120} className={INPUT} /></label>
              <label className={LABEL}>{t("fFor")}<textarea name="description" rows={4} required className={INPUT} /><span className={`${HINT} block`}>{t("fForHint")}</span></label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={LABEL}>{t("fGoal")}<input name="goal" type="number" min="1" required className={INPUT} /></label>
                <label className={LABEL}>{t("fCurrency")}<select name="currency" defaultValue={suggestCurrencyForCountry(me?.country)} className={INPUT}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></label>
                <label className={LABEL}>{t("fLast")}<input name="deadline" type="date" className={INPUT} /></label>
                <label className={LABEL}>{t("fType")}<select name="campaignType" defaultValue="donation" className={INPUT}><option value="donation">{t("fGift")}</option><option value="reward">{t("fReward")}</option></select></label>
              </div>
              <details><summary className={SUMMARY}>{t("fTiers")}</summary>
                <p className={HINT}>{t("fTiersHint")}</p>
                {[1, 2, 3].map((n) => (
                  <fieldset key={n} className="m-0 mt-4 grid gap-4 border-0 border-t border-solid border-dark-slate/15 p-0 pt-4 sm:grid-cols-2">
                    <legend className="sr-only">{t("tier", { n })}</legend>
                    <label className={`${LABEL} sm:col-span-2`}>{t("tier", { n })}<input name="tierTitle" className={INPUT} /></label>
                    <label className={LABEL}>{t("tierLeast")}<input name="tierMinAmount" type="number" min="1" className={INPUT} /></label>
                    <label className={LABEL}>{t("tierMost")}<input name="tierMaxBackers" type="number" min="1" className={INPUT} /></label>
                    <label className={`${LABEL} sm:col-span-2`}>{t("tierWhat")}<input name="tierDescription" className={INPUT} /></label>
                  </fieldset>
                ))}
              </details>
              <p className="text-[16px]">{t("feeNote", { fee: 5 })}</p>
              <div><button type="submit" className={MAIN}>{t("startFunding")}</button></div>
            </form>
          </details>
        )}
        {recurring}
      </div>
    );
  }

  const fmt = (n: number) => formatCurrency(n, c.currency, locale);
  const raised = c.pledges.reduce((n, p) => n + p.amount, 0);
  const promised = c.pledges.filter((p) => !p.stripeSessionId).reduce((n, p) => n + p.amount, 0);
  const pct = Math.floor((raised / c.goal) * 100);
  const over = campaignOver(c, new Date());
  const cards = isStripeConfigured();
  const card = cards && c.stripeOnboardingStatus === "complete";
  const tiers: Tier[] = c.campaignType !== "reward" ? [] : c.rewardTiers.map((x) => ({ id: x.id, title: x.title, description: x.description, minAmount: x.minAmount, left: x.maxBackers === null ? null : Math.max(0, x.maxBackers - x._count.pledges) }));
  const mine = c.pledges.filter((p) => p.userId === userId).reduce((n, p) => n + p.amount, 0);
  const spent = c.expenses.reduce((n, e) => n + e.amount, 0);

  return (
    <div data-funding className={ROOM}>
      <RoomTop title={c.title} lead={over === "closed" ? t("isClosed") : over === "late" ? t("isLate") : c.deadline ? t("until", { date: day(c.deadline, "UTC") }) : t("noLast")} />
      <div className="mt-6">
        <p className={`${DISPLAY} m-0 text-[26px] leading-tight`}>{t("raised", { sum: fmt(raised), goal: fmt(c.goal) })}</p>
        <div role="img" aria-label={t("pctGoal", { pct })} className="mt-3 h-4 overflow-hidden rounded-full bg-[var(--t)] ring-1 ring-inset ring-[var(--c)]/40"><div className="h-full rounded-full bg-[var(--c)]" style={{ width: `${Math.min(100, pct)}%` }} /></div>
        <p className="m-0 mt-2 text-[16px]">{t("pctGoal", { pct })} · {t("gifts", { count: c.pledges.length })}</p>
        {promised > 0 && <p className="m-0 mt-1 text-[16px]">{t("promised", { sum: fmt(promised) })}</p>}
      </div>
      <Part title={t("whatFor")}><p className="m-0 mt-2 max-w-[68ch] whitespace-pre-wrap text-[17px] leading-relaxed [overflow-wrap:anywhere]">{c.description || t("whatForNone")}</p></Part>
      {!over && (
        <Part title={t("howTo")}>
          {!isOpenCampaignType(c.campaignType) ? <p className="m-0 mt-2 text-[17px]">{t("tokensClosed")}</p>
            : !userId ? (<>
              <p className="m-0 mt-2 text-[17px] leading-relaxed">{t(card ? "byCard" : "byPromise", { fee: c.platformFee })}</p>
              {tiers.length > 0 && <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">{tiers.map((x) => <li key={x.id} className="flex justify-between gap-4 py-3 text-[16px]"><span><b>{x.title}</b>{x.description && <span className="block">{x.description}</span>}{x.left === 0 && <span className="block text-[15px] text-dark-slate/85">{t("rewardLeft", { count: 0 })}</span>}</span><span className="shrink-0 font-semibold">{t("from", { sum: fmt(x.minAmount) })}</span></li>)}</ul>}
              <Link href={`/login?callbackUrl=${encodeURIComponent(`/${locale}/projects/${slug}/funding`)}`} className={`${MAIN} mt-4`}>{t("loginToGive")}</Link>
            </>) : (<>
              {mine > 0 && <p className="m-0 mt-2 text-[17px] font-semibold">{t("mine", { sum: fmt(mine) })}</p>}
              <Give campaignId={c.id} slug={slug} currency={c.currency} tiers={tiers} card={card} fee={c.platformFee} />
            </>)}
        </Part>
      )}
      {(c.expenses.length > 0 && (inside || c.currency === "SEK")) && (
        <Part title={t("spent", { sum: fmt(spent) })}>
          <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">{c.expenses.map((e) => <li key={e.id} className="flex justify-between gap-4 py-3 text-[16px]"><span className="min-w-0"><b className="[overflow-wrap:anywhere]">{e.title}</b>{e.description && <span className="block">{e.description}</span>}<span className="block text-[15px] text-dark-slate/85">{[day(e.date), e.milestone?.title].filter(Boolean).join(" · ")}</span></span><span className="shrink-0 font-semibold">{fmt(e.amount)}</span></li>)}</ul>
        </Part>
      )}
      {lead && (
        <Part title={t("leadPart")}>
          {!over && cards && !card && <ConnectCards campaignId={c.id} slug={slug} begun={c.stripeOnboardingStatus === "pending"} />}
          <details className="mt-3"><summary className={SUMMARY}>{t("eAdd")}</summary>
            <p className={HINT}>{t("ePublic")}</p>
            <form action={addExpense.bind(null, c.id, slug)} className="mt-4 grid max-w-[640px] gap-4 sm:grid-cols-2">
              <label className={`${LABEL} sm:col-span-2`}>{t("eWhat")}<input name="title" required className={INPUT} /></label>
              <label className={LABEL}>{t("amount", { currency: c.currency })}<input name="amount" type="number" min="1" required className={INPUT} /></label>
              <label className={LABEL}>{t("eNote")}<input name="description" className={INPUT} /></label>
              {project.milestones.length > 0 && <label className={`${LABEL} sm:col-span-2`}>{t("eMilestone")}<select name="milestoneId" defaultValue="" className={INPUT}><option value="">{t("eNoMilestone")}</option>{project.milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></label>}
              <div className="sm:col-span-2"><button type="submit" className={LIGHT}>{t("eAdd")}</button></div>
            </form>
          </details>
          <p className="m-0 mt-2 text-[16px]"><a href={`/api/projects/${slug}/funding/export`} className={LINKED}>{t("export")}</a></p>
          {c.status === "active" && <details className="mt-2"><summary className={SUMMARY}>{t("close")}</summary><p className="m-0 text-[16px]">{t("closeSure")}</p><form action={closeCampaign.bind(null, c.id, slug)}><button type="submit" className={`${LIGHT} mt-3`}>{t("closeYes")}</button></form></details>}
        </Part>
      )}
      {recurring}
      {c.pledges.length > 0 && (
        <WorkspaceAside title={t("given")} orInline>
          <InlineTitle>{t("given")}</InlineTitle>
          <p className="m-0 text-[15px] text-dark-slate/85">{t(inside ? "givenTeam" : "givenOthers")}</p>
          <ul data-given className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-t border-dark-slate/15 p-0">
            {c.pledges.map((p) => (
              <li key={p.id} className="py-3 text-[16px]">
                <span className="flex justify-between gap-4"><b className="min-w-0 [overflow-wrap:anywhere]">{p.userId === userId ? t("you") : inside ? p.user.name ?? t("someone") : t("someone")}</b><b className="shrink-0">{fmt(p.amount)}</b></span>
                {p.message && <span className="mt-1 block [overflow-wrap:anywhere]">{p.message}</span>}
                <span className="block text-[15px] text-dark-slate/85">{[day(p.createdAt), p.rewardTier?.title, !p.stripeSessionId && t("isPromise")].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </WorkspaceAside>
      )}
    </div>
  );
}
