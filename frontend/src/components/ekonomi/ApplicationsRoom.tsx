import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import SideRows, { type SideGroup, type SideRow } from "@/components/workspace/SideRows";
import { isAiCallAllowed, resolveAiMode } from "@/lib/aiMode";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { reviewLeadDays, suggestEntity } from "@/lib/fundingCalls/review";
import { applicationOutside } from "@/lib/fundingRoomRules";
import { prisma } from "@/lib/prisma";
import { canViewDraft } from "@/lib/projectVisibility";
import Application, { MatchButtons, Need, type ApplicationData } from "./Application";
import { kr } from "./look";
import { LINKED, ROOM, RoomTop } from "./parts";

const WRITING = ["draft", "ai_drafted", "changes_requested"];

// Ansökningar in one place (#1073): ours with their last day, then money that
// might fit; the one opened stands to the right. Outside the team one reads
// which we've applied to and how it went, never what we wrote or what the
// reviewer said: others may be after the same money.
export default async function ApplicationsRoom({ slug }: { slug: string }) {
  const [session, locale, t] = await Promise.all([auth(), getLocale(), getTranslations("OnePlace.money")]);
  const userId = session?.user?.id ?? null;
  const now = new Date();
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, publishedAt: true, estimatedFundingNeedSek: true, fundingCallId: true,
      fundingCall: { select: { slug: true, title: true } },
      fundingCallMatches: {
        where: { dismissedAt: null, fundingCall: { status: "PUBLISHED", slug: { not: null }, OR: [{ rolling: true }, { deadline: { gt: now } }] } },
        select: { id: true, fundingCallId: true, reasons: true, fundingCall: { select: { slug: true, title: true, deadline: true, rolling: true, fundingSource: { select: { name: true } } } } },
      },
      fundingMatches: { where: { dismissedAt: null }, orderBy: { matchedAt: "desc" }, include: { fundingSource: true } },
      fundingApplications: {
        orderBy: { createdAt: "desc" },
        include: {
          fundingSource: true,
          fundingCall: { select: { slug: true, title: true, requirements: true, applyUrl: true, url: true, deadline: true, cofunding: true, applicantTypes: true } },
          applicantEntity: { select: { name: true } },
          reviews: { orderBy: { createdAt: "desc" }, select: { level: true, result: true, motivation: true, findings: true } },
        },
      },
    },
  });
  if (!project) notFound();
  const [inside, lead, ai] = await Promise.all([
    canViewDraft(project.id, userId),
    userId ? hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES) : false,
    resolveAiMode({ projectId: project.id, feature: "funding-applications" }),
  ]);
  const entities = lead && project.fundingApplications.some((a) => a.fundingCall) ? await prisma.commercialUmbrellaEntity.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, kind: true, status: true, applicantTypes: true } }) : [];
  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const last = (d: Date | null) => (d ? t(d < now ? "wasLast" : "last", { date: day(d) }) : t("anyTime"));

  const ours: (SideRow & { due: number })[] = project.fundingApplications.flatMap((a) => {
    const outside = applicationOutside(a.status);
    if (!inside && !outside) return [];
    const call = a.fundingCall;
    const status = inside ? t(`status.${a.status}`) : t(`outside.${outside!}`);
    const open = !["submitted", "awarded", "rejected", "withdrawn", "review_rejected"].includes(a.status);
    const deadline = call ? call.deadline : a.deadline;
    const more = call?.slug && <p className="m-0 mt-3 text-[16px]"><Link href={`/utlysningar/${call.slug}`} className={LINKED}>{t("readCall")}</Link></p>;
    const check = a.reviews.find((r) => r.level === "CHECK"), human = a.reviews.find((r) => r.level === "HUMAN");
    const suggested = call ? suggestEntity(call.applicantTypes, entities) : null;
    const data: ApplicationData | null = !inside ? null : {
      id: a.id, status: a.status, call: !!call, requirements: call?.requirements ?? [], requirementsDone: a.requirementsDone, applyUrl: call ? call.applyUrl || call.url : a.fundingSource.applicationUrl,
      entityId: a.applicantEntityId, entityName: a.applicantEntity?.name ?? null, amount: a.amountRequestedSek, cofunding: call?.cofunding ?? null, cofundingNote: a.cofundingNote,
      reviewBy: call?.deadline ? new Date(call.deadline.getTime() - reviewLeadDays() * 86_400_000).toISOString() : null, draft: a.draftMarkdown, outcomeNote: a.outcomeNote,
      findings: check?.result === "CHANGES" && WRITING.includes(a.status) ? check.findings : [], decision: human ? { ok: human.result === "OK", changes: human.result === "CHANGES", motivation: human.motivation } : null,
    };
    return [{
      id: a.id, title: call?.title ?? a.fundingSource.name, due: open ? deadline?.getTime() ?? Infinity : Infinity,
      text: a.status === "awarded" && a.outcomeAmountSek ? `${status}: ${kr(a.outcomeAmountSek)}` : status,
      meta: [call && a.fundingSource.name, open ? last(deadline) : a.submittedAt && t("sentAt", { date: day(a.submittedAt) })].filter(Boolean).join(" · "),
      body: data
        ? <>{more}<Application key={a.status} app={data} slug={slug} lead={lead} draftHelp={isAiCallAllowed(ai.mode, "agent")} entities={entities.map((e) => ({ id: e.id, name: e.name, kind: e.kind, exists: e.status === "EXISTS", suggested: e.id === suggested }))} /></>
        : <>{more}<p className="m-0 mt-3 max-w-[62ch] text-[16px]">{t("teamReads")}</p></>,
    }];
  });
  ours.sort((a, b) => a.due - b.due);

  const appliedCalls = new Set(project.fundingApplications.map((a) => a.fundingCallId).filter(Boolean));
  const appliedSources = new Set(project.fundingApplications.filter((a) => !a.fundingCallId).map((a) => a.fundingSourceId));
  const fits: SideRow[] = [
    ...project.fundingCallMatches.filter((m) => !appliedCalls.has(m.fundingCallId)).sort((a, b) => (a.fundingCall.deadline?.getTime() ?? Infinity) - (b.fundingCall.deadline?.getTime() ?? Infinity)).map((m) => ({
      id: m.id, title: m.fundingCall.title, text: m.fundingCall.fundingSource.name, meta: last(m.fundingCall.rolling ? null : m.fundingCall.deadline),
      body: <><p className="m-0 mt-3 text-[16px] font-semibold">{t("whyFits")}</p><ul className="m-0 mt-1 list-disc pl-5 text-[16px]">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul><p className="m-0 mt-3 text-[16px]"><Link href={`/utlysningar/${m.fundingCall.slug}`} className={LINKED}>{t("readCall")}</Link></p>{lead && <MatchButtons slug={slug} matchId={m.id} callId={m.fundingCallId} />}</>,
    })),
    ...project.fundingMatches.filter((m) => !appliedSources.has(m.fundingSourceId)).map(({ id, fundingSource: s }) => ({
      id, title: s.name, text: [s.organization !== s.name && s.organization, s.minAmountSek && s.maxAmountSek ? `${kr(s.minAmountSek)}–${kr(s.maxAmountSek)}` : s.maxAmountSek ? t("upTo", { sum: kr(s.maxAmountSek) }) : null].filter(Boolean).join(" · "), meta: s.nextDeadline ? last(s.nextDeadline) : undefined,
      body: <>{s.description && <p className="m-0 mt-3 max-w-[62ch] text-[16px] leading-relaxed">{s.description}</p>}{lead && <MatchButtons slug={slug} matchId={id} sourceId={s.id} />}</>,
    })),
  ];
  const groups: SideGroup[] = [{ title: t("ours"), rows: ours, empty: t("oursNone") }];
  if (inside || fits.length > 0) groups.push({ title: t("fits"), lead: fits.length ? t("fitsLead") : undefined, rows: fits, empty: t("fitsNone") });
  const aim = project.fundingCall;

  return (
    <div data-applications className={ROOM}>
      <RoomTop title={t("applications")} lead={t(inside ? "applicationsLead" : "applicationsLeadOutside")} />
      {inside && aim && (
        <section className="mt-6 border-l-[5px] border-[var(--c)] pl-5">
          <p className="m-0 text-[17px]">{t("aim")} {aim.slug ? <Link href={`/utlysningar/${aim.slug}`} className={LINKED}>{aim.title}</Link> : <b>{aim.title}</b>}</p>
          {!project.publishedAt && <p className="m-0 mt-1 max-w-[62ch] text-[16px] text-dark-slate/90">{t("aimPrivate")}</p>}
          {lead && project.fundingCallId && !appliedCalls.has(project.fundingCallId) && <MatchButtons slug={slug} callId={project.fundingCallId} />}
        </section>
      )}
      <SideRows groups={groups} />
      {lead && <Need slug={slug} value={project.estimatedFundingNeedSek} />}
    </div>
  );
}
