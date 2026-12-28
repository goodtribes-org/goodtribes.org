import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { loadMoney } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { CARD, DISPLAY, H2, LINK, ORANGE, QUIET, TEXT } from "../pageStyle";

/** Only what anyone may read: asked for as nobody, so no names and nothing that waits. */
export async function loadPublicMoney(projectId: string) {
  const [money, campaign] = await Promise.all([
    loadMoney(projectId, null, ""),
    prisma.fundingCampaign.findUnique({ where: { projectId }, select: { title: true, goal: true, currency: true, deadline: true, status: true, pledges: { select: { amount: true, userId: true } } } }),
  ]);
  const running = campaign?.status === "active" && (!campaign.deadline || campaign.deadline > new Date()) ? campaign : null;
  return { came: money.totals.came, left: money.totals.left, rows: money.rows.length, campaign: running };
}

export default async function MoneySection({ slug, locale, money: { came, left, rows, campaign }, isLead }: { slug: string; locale: string; money: Awaited<ReturnType<typeof loadPublicMoney>>; isLead: boolean }) {
  const [t, tPublic] = await Promise.all([getTranslations("ProjectPage"), getTranslations("ProjectPublic")]);
  const amount = (n: number, currency = "SEK") => new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  const used = came - left;
  const raised = campaign?.pledges.reduce((n, p) => n + p.amount, 0) ?? 0;
  const pct = campaign && campaign.goal > 0 ? Math.min(100, Math.round((raised / campaign.goal) * 100)) : 0;
  const days = campaign?.deadline ? Math.max(0, Math.ceil((campaign.deadline.getTime() - Date.now()) / 86400000)) : null;
  return (
    <section id="pengar" className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className={H2}>{t("moneyHeading")}</h2>
        {isLead && <Link href={`/projects/${slug}/ekonomi`} className={QUIET}>{t("addMoney")}</Link>}
      </div>
      {rows > 0 ? (
        <>
          <dl className="m-0 mt-4 flex flex-wrap gap-x-10 gap-y-4">
            {([[t("cameIn"), came], ...(used > 0 ? [[t("used"), used] as const] : [])] as const).map(([label, n]) => (
              <div key={label}><dt className="text-[16px] text-dark-slate">{label}</dt><dd className={`${DISPLAY} m-0 text-[30px] font-extrabold leading-tight text-dark-slate`}>{amount(n)}</dd></div>
            ))}
          </dl>
          {used <= 0 && <p className={`${TEXT} mt-3`}>{t("notUsedYet")}</p>}
        </>
      ) : isLead && !campaign && <p className={`${TEXT} mt-3`}>{t("noMoneyYet")}</p>}
      {campaign && (
        <div className="mt-5">
          <p className={TEXT}>{t("collecting", { title: campaign.title })}</p>
          <p className="m-0 mt-2 text-[17px] text-dark-slate"><strong>{amount(raised, campaign.currency)}</strong> {tPublic("ofGoal", { goal: amount(campaign.goal, campaign.currency) })}</p>
          <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-[#DADFDC]"><span className="block h-full rounded-full bg-[color:var(--c)]" style={{ width: `${pct}%` }} /></span>
          <p className="m-0 mt-2 text-[15px] text-dark-slate/80">{[tPublic("backers", { count: new Set(campaign.pledges.map((p) => p.userId)).size }), days !== null && tPublic("daysLeft", { days })].filter(Boolean).join(", ")}</p>
          <Link href={`/projects/${slug}/funding`} className={`${ORANGE} mt-4`}>{t("supportUs")}</Link>
        </div>
      )}
      {rows > 0 && <div className="mt-2"><Link href={`/projects/${slug}/ekonomi`} className={LINK}>{t("allMoney")} <ArrowRight aria-hidden className="h-4 w-4" /></Link></div>}
    </section>
  );
}
