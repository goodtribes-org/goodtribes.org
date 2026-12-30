import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DISPLAY } from "@/components/resan/styles";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { profitShares } from "@/lib/fundingRoomRules";
import { isCommercialLegalType } from "@/lib/legalType";
import { prisma } from "@/lib/prisma";
import { kr } from "./look";
import { InlineTitle, LINKED, Part, ROOM, RoomTop } from "./parts";

// Vinstfördelning in one place (#1073): what is proposed with the sums worked
// out and how the shares come about; earlier years to the right. It says what
// the platform does today (executeProfitDistribution), and never who got what.
export default async function ProfitRoom({ slug }: { slug: string }) {
  const [locale, t, project] = await Promise.all([getLocale(), getTranslations("OnePlace.money"), prisma.project.findUnique({ where: { slug }, select: { id: true, legalType: true } })]);
  if (!project) notFound();
  if (!isCommercialLegalType(project.legalType)) return <div className={ROOM}><RoomTop title={t("profit")} lead={t("profitNot")} /></div>;
  const all = await prisma.profitDistributionProposal.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, include: { distribution: { include: { _count: { select: { allocations: true } } } } } });
  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const pct = (n: number) => t("pct", { pct: Number(n.toFixed(1)) });
  const now = all.filter((p) => !p.distribution), done = all.filter((p) => p.distribution);
  const table = (rows: [string, string | null, number][], total: number) => (
    <table className="mt-3 w-full max-w-[560px] border-collapse text-[16px]">
      <tbody>{rows.map(([k, share, sum]) => <tr key={k} className="border-t border-dark-slate/15"><th scope="row" className="py-2.5 pr-3 text-left font-normal">{k}</th>{share && <td className="whitespace-nowrap px-2 py-2.5 text-right">{share}</td>}<td className="whitespace-nowrap py-2.5 text-right font-semibold">{kr(sum)}</td></tr>)}</tbody>
      <tfoot><tr className="border-t-2 border-dark-slate/40 font-bold"><th scope="row" colSpan={rows[0]?.[1] ? 2 : 1} className="py-2.5 text-left">{t("profitAll")}</th><td className="whitespace-nowrap py-2.5 text-right">{kr(total)}</td></tr></tfoot>
    </table>
  );
  return (
    <div data-profit className={ROOM}>
      <RoomTop title={t("profit")} lead={t("profitLead")} />
      {now.length === 0 && <p className="m-0 mt-6 border-t border-dark-slate/15 pt-6 text-[17px]">{t("profitNone")}</p>}
      {now.map((p) => {
        const s = profitShares(p);
        return (
          <section key={p.id} className="mt-7 border-t border-dark-slate/15 pt-6">
            <h2 className={`${DISPLAY} m-0 text-[24px] leading-tight`}>{t("profitProposal", { sum: kr(p.auditedProfitSek) })}</h2>
            <p className="m-0 mt-1 text-[16px]"><b>{t(`profitStatus.${p.status}`)}</b> · {day(p.createdAt)}</p>
            {table([[t("toWork"), pct(p.proposedOperationsPct), s.operations], [t("toFund"), pct(p.proposedImpactFundPct), s.fund], [t("toPeople"), pct(100 - p.proposedOperationsPct - p.proposedImpactFundPct), s.people]], p.auditedProfitSek)}
            {p.decisionNote && <p className="m-0 mt-3 max-w-[62ch] whitespace-pre-line text-[16px]">{p.decisionNote}</p>}
            {p.pollId && <p className="m-0 mt-3 text-[16px]"><Link href={`/projects/${slug}/polls/${p.pollId}`} className={LINKED}>{t(p.status === "pending" ? "toPoll" : "seePoll")}</Link></p>}
          </section>
        );
      })}
      <Part title={t("profitHow")}>
        <ol className="m-0 mt-2 max-w-[66ch] list-decimal space-y-3 pl-6 text-[17px] leading-relaxed">{(["how1", "how2", "how3", "how4"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
        <p className="m-0 mt-4 text-[16px]"><Link href="/impact-fond/mina-fordelningar" className={LINKED}>{t("myShare")}</Link></p>
      </Part>
      {done.length > 0 && (
        <WorkspaceAside title={t("profitBefore")} orInline>
          <InlineTitle>{t("profitBefore")}</InlineTitle>
          {done.map((p) => <section key={p.id} className="border-t border-dark-slate/15 py-4"><h3 className={`${DISPLAY} m-0 text-[21px]`}>{day(p.executedAt ?? p.distribution!.createdAt)}</h3>{table([[t("toWork"), null, p.distribution!.operationsShareSek], [t("toFund"), null, p.distribution!.impactFundShareSek], [t("toPeople"), null, p.distribution!.remainingShareSek]], p.distribution!.auditedProfitSek)}<p className="m-0 mt-2 text-[15px] text-dark-slate/85">{t("sharedBy", { count: p.distribution!._count.allocations })}</p></section>)}
        </WorkspaceAside>
      )}
    </div>
  );
}
