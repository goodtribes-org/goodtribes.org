import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import type { Partnership } from "@prisma/client";
import { LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { DISPLAY } from "@/components/resan/styles";
import { Link } from "@/i18n/navigation";
import type { MatchedOrganisation } from "@/lib/partnershipMatching";
import { prisma } from "@/lib/prisma";
import { AnswerPartner, AskPartner, EndPartner } from "./partners";

type Row = Partnership & { organisation: { name: string; slug: string } };
const HOW = ["sponsor", "partner", "supporter"] as const;

// Partnerskap in one place (#1073): those who ask first, then the project's
// partners, those we wait for, and the question to someone new.
export default async function PartnersRoom({ slug, partnerships, matches }: { slug: string; partnerships: Row[]; matches: MatchedOrganisation[] }) {
  const t = await getTranslations("OnePlace.partners");
  const busy = partnerships.filter((p) => p.status === "pending" || p.status === "active").map((p) => p.organisationId);
  const orgs = await prisma.organisation.findMany({ where: { isPublic: true, id: { notIn: busy } }, select: { slug: true, name: true }, orderBy: { name: "asc" } });
  const asking = partnerships.filter((p) => p.status === "pending" && p.proposedBy === "org");
  const waiting = partnerships.filter((p) => p.status === "pending" && p.proposedBy !== "org");
  const ours = partnerships.filter((p) => p.status === "active");
  const before = partnerships.filter((p) => p.status !== "pending" && p.status !== "active");
  const how = (p: Row) => { const k = HOW.find((x) => x === p.type); return k ? t(k) : p.type; };
  const list = (rows: Row[], side?: (p: Row) => ReactNode, under?: (p: Row) => ReactNode) => (
    <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {rows.map((p) => (
        <li key={p.id} className="py-4">
          <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-1">
            <div className="min-w-0 flex-1"><Link href={`/org/${p.organisation.slug}`} className={`${DISPLAY} inline-flex min-h-11 items-center text-[21px] leading-tight underline-offset-4 [overflow-wrap:anywhere] hover:underline`}>{p.organisation.name}</Link><p className="m-0 mt-1 max-w-[62ch] text-[16px] [overflow-wrap:anywhere]">{[how(p), p.description].filter(Boolean).join(" · ")}</p></div>
            {side?.(p)}
          </div>
          {under?.(p)}
        </li>
      ))}
    </ul>
  );
  return (
    <div data-setting-room className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      {asking.length > 0 && <Part title={t("asking")} lead={t("askingThen")}>{list(asking, undefined, (p) => <AnswerPartner id={p.id} name={p.organisation.name} />)}</Part>}
      <Part title={t("ours")}>{ours.length > 0 ? list(ours, (p) => <EndPartner id={p.id} name={p.organisation.name} />) : <p className="m-0 mt-3 border-t border-dark-slate/15 pt-4 text-[17px]">{t("none")}</p>}</Part>
      {waiting.length > 0 && <Part title={t("waiting")}>{list(waiting)}</Part>}
      <Part title={t("ask")}>
        {matches.length > 0 && <p className="m-0 mt-1 max-w-[62ch] text-[17px] leading-relaxed">{t("suggest")}: {matches.map((m, i) => <span key={m.slug}>{i > 0 && ", "}<Link href={`/org/${m.slug}`} className={LINKED}>{m.name}</Link></span>)}. {t("suggestLead")}</p>}
        {orgs.length > 0 ? <AskPartner key={partnerships.length} slug={slug} orgs={orgs} /> : <p className="m-0 mt-3 text-[17px]">{t("noOrgs")}</p>}
      </Part>
      {before.length > 0 && <Part title={t("before")}>{list(before, (p) => <span className="text-[16px]">{t(p.status === "declined" ? "declined" : "revoked")}</span>)}</Part>}
    </div>
  );
}
