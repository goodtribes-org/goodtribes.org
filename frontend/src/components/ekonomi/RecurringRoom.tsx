import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import AddRecurringFundingForm from "@/app/[locale]/projects/[slug]/(workspace)/funding/recurring/AddRecurringFundingForm";
import EndSourceButton from "@/app/[locale]/projects/[slug]/(workspace)/funding/recurring/EndSourceButton";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { kr } from "./look";
import { Part, ROOM, RoomTop, SUMMARY } from "./parts";

/** Money that comes back regularly (#1073), written in by the leads. Never added up over different intervals. */
export default async function RecurringRoom({ slug }: { slug: string }) {
  const [session, t, tr] = await Promise.all([auth(), getTranslations("OnePlace.money"), getTranslations("RecurringFundingPage")]);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, recurringFundingSources: { orderBy: { createdAt: "desc" } } } });
  if (!project) notFound();
  const lead = session?.user?.id ? await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES) : false;
  const TYPE = { MEMBERSHIP_FEES: "typeMembershipFees", GRANT: "typeGrant", SUBSCRIPTION: "typeSubscription", REVENUE_SHARE: "typeRevenueShare", OTHER: "typeOther" } as const;
  const list = (rows: typeof project.recurringFundingSources, end: boolean) => (
    <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {rows.map((s) => <li key={s.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-[16px]"><span className="min-w-0 flex-1 basis-[200px]"><b className="[overflow-wrap:anywhere]">{s.label}</b><span className="block text-[15px] text-dark-slate/85">{[tr(TYPE[s.type]), s.sourceName].filter(Boolean).join(" · ")}</span>{s.note && <span className="block">{s.note}</span>}</span><span className="font-semibold">{t(`every.${s.interval}`, { sum: kr(s.amountSek) })}</span>{end && <span data-end-source><EndSourceButton id={s.id} projectSlug={slug} /></span>}</li>)}
    </ul>
  );
  const active = project.recurringFundingSources.filter((s) => !s.endedAt), ended = project.recurringFundingSources.filter((s) => s.endedAt);
  return (
    <div className={ROOM}>
      <Link href={`/projects/${slug}/funding`} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-semibold text-[var(--c)] underline-offset-4 hover:underline"><ArrowLeft aria-hidden className="h-5 w-5" />{t("funding")}</Link>
      <RoomTop title={t("recurring")} lead={t("recurringLead")} />
      {active.length ? list(active, lead) : <p className="m-0 mt-6 border-t border-dark-slate/15 pt-6 text-[17px]">{t("recurringNone")}</p>}
      {lead && <details className="mt-5"><summary className={SUMMARY}>{t("recurringAdd")}</summary><div data-poll-form className="max-w-[640px]"><AddRecurringFundingForm projectSlug={slug} /></div></details>}
      {ended.length > 0 && <Part title={tr("endedHeading")}>{list(ended, false)}</Part>}
    </div>
  );
}
