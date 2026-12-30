import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { RevisionChange } from "@/app/[locale]/projects/[slug]/(workspace)/changes/RevisionItem";
import { LINKED, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { DISPLAY, MAIN } from "@/components/resan/styles";
import Face from "@/components/teamet/Face";
import { Link } from "@/i18n/navigation";
import { agentUserIds } from "@/lib/aiAgents";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { parseRevisionField } from "@/lib/projectRevisions";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { toProxyUrl } from "@/lib/storageUrl";
import { loadWaiting, type WaitingItem } from "@/lib/waitingRoom";
import { AnswerDecision, FormDone, WaitingList, YesNo } from "./answers";

const DAY = 86_400_000;

// Väntar på mig in one place (#1073): what only this person can answer in the
// project, oldest first. Who it is about, what they said, what the answer
// leads to, and the answer itself. Nothing to the right.
export default async function WaitingRoom({ project, me }: { project: { id: string; slug: string }; me: string }) {
  const [t, locale, role] = await Promise.all([getTranslations("OnePlace.waiting"), getLocale(), getProjectRole(project.id, me)]);
  const items = await loadWaiting({ project, me, realLead: isLeadRole(role) });
  const changes = items.flatMap((i) => (i.kind === "revision" ? i.id : []));
  const [revisions, current, agents, label] = changes.length
    ? await Promise.all([prisma.projectRevision.findMany({ where: { id: { in: changes } }, include: { author: { select: { id: true, name: true } } } }), loadProposableValues(project.id), agentUserIds(), revisionFieldLabels(locale)])
    : [[], () => null, new Set<string>(), (f: string) => f];
  const now = Date.now(), base = `/projects/${project.slug}`;

  const row = (i: WaitingItem): { title: string; said?: string | null; then: string; answer: ReactNode } | null => {
    const name = i.who?.name ?? t("someone");
    switch (i.kind) {
      case "join":
        return { title: t("join", { name }), said: i.message, then: t("joinThen", { name }), answer: <YesNo kind="join" id={i.id} slug={project.slug} yes={t("joinYes")} no={t("no")} label={name} /> };
      case "offer":
        return { title: t("offer", { name, task: i.task.title }), said: [i.answer, i.message].filter(Boolean).join("\n"), then: t("offerThen", { name }), answer: <YesNo kind="offer" id={i.id} slug={project.slug} yes={t("offerYes")} no={t("no")} label={name} /> };
      case "partner":
        return { title: t("partner", { name }), said: i.text, then: t("partnerThen", { name }), answer: <YesNo kind="partner" id={i.id} slug={project.slug} yes={t("partnerYes")} no={t("no")} label={name} /> };
      case "card":
        return { title: i.who ? t("card", { name, task: i.task }) : t("cardNobody", { task: i.task }), said: i.text, then: i.who ? t("cardThen", { name }) : t("cardThenNobody"), answer: <Link href={`${base}/tasks?card=${i.id}`} className={`${MAIN} mt-4`}>{t("cardOpen")}</Link> };
      case "reaction":
        return {
          title: t(i.reaction === "OBJECTION" ? "objection" : "question", { name, decision: i.decision }),
          said: i.text,
          then: t("reactionThen", { name }),
          answer: <><p className="m-0 mt-1 text-[16px]"><Link href={i.href} className={`${LINKED} inline-flex min-h-11 items-center`}>{t("seeDecision")}</Link></p><AnswerDecision slug={project.slug} target={i.target} id={i.id} /></>,
        };
      case "form":
        return {
          title: t("form", { name, form: i.form.title }),
          then: t("formThen", { name }),
          answer: <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-[16px]"><a href={`mailto:${i.email}`} className={`${MAIN} max-w-full [overflow-wrap:anywhere]`}>{t("formWrite", { email: i.email })}</a><FormDone id={i.id} label={name} /><Link href={i.href} className={`${LINKED} inline-flex min-h-11 items-center`}>{t("formSee")}</Link></div>,
        };
      case "revision": {
        const r = revisions.find((x) => x.id === i.id), target = r && parseRevisionField(r.field);
        if (!r || !target) return null;
        return { title: t("revision", { name, field: label(i.field) }), then: t("revisionThen"), answer: <div data-plain data-change><RevisionChange r={r} target={target} now={current(r.field)} isLead userId={me} byAgent={agents.has(r.author.id)} locale={locale} /></div> };
      }
    }
  };

  return (
    <div data-waiting className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      <WaitingList count={items.length}>
        {items.length === 0 ? (
          <div className="mt-6 border-t border-dark-slate/15 pt-5"><p className={`${DISPLAY} m-0 text-[21px]`}>{t("none")}</p><p className="m-0 mt-1 max-w-[62ch] text-[17px]">{t("noneText")}</p></div>
        ) : (
          <ul className="m-0 mt-6 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
            {items.map((i) => {
              const r = row(i);
              return r && (
                <li key={`${i.kind}-${i.id}`} data-kind={i.kind} className="flex gap-4 py-6">
                  <span className="hidden sm:block"><Face name={i.who?.name ?? "?"} image={i.who?.image ? toProxyUrl(i.who.image) : null} size={48} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className={`${DISPLAY} m-0 max-w-[40ch] text-[21px] leading-tight [overflow-wrap:anywhere]`}>{r.title}</h2>
                    <p className="m-0 mt-1 text-[15px] text-dark-slate/85">{t("days", { days: Math.max(0, Math.floor((now - i.at.getTime()) / DAY)) })}</p>
                    {r.said && <blockquote className="m-0 mt-3 max-w-[62ch] whitespace-pre-line border-l-[5px] border-[var(--c)] py-0.5 pl-4 text-[17px] leading-relaxed [overflow-wrap:anywhere]">{r.said}</blockquote>}
                    <p className="m-0 mt-3 max-w-[62ch] text-[16px] leading-relaxed text-dark-slate/85">{r.then}</p>
                    {r.answer}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </WaitingList>
    </div>
  );
}
