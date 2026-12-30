import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { InlineTitle, LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import WorkspaceAside from "@/components/workspace/WorkspaceAside";
import { isCommercialLegalType } from "@/lib/legalType";
import { APPROVER_BONUS_TOKENS, CREATOR_BONUS_TOKENS } from "@/lib/payoutMath";
import { PHASE_BONUS_RATE, PHASE_BONUS_RATE_CONFIRMED } from "@/lib/phaseBonusRules";
import { prisma } from "@/lib/prisma";
import { PRIORITY_TOKEN_VALUES } from "@/lib/priorityTokens";
import { loadTeamRoom } from "@/lib/teamRoom";
import { holdings } from "@/lib/teamRoomRules";
import Face from "./Face";

// Tribe Tokens in one place (#1073): what they give and who has how many; to
// the right how one gets them, with the sums the platform really pays.
export default async function TokensRoom({ slug }: { slug: string }) {
  const [locale, t, session] = await Promise.all([getLocale(), getTranslations("OnePlace.people"), auth()]);
  const me = session?.user?.id ?? null;
  const d = await loadTeamRoom(slug, me);
  if (!d) notFound();
  const list = holdings([...d.tokens].map(([userId, tokens]) => ({ userId, tokens })), d.agents);
  const people = new Map((await prisma.user.findMany({ where: { id: { in: list.map((h) => h.userId) } }, select: { id: true, name: true, image: true } })).map((u) => [u.id, u]));
  const num = (n: number) => n.toLocaleString(locale === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 1 });
  const worth = Object.values(PRIORITY_TOKEN_VALUES);
  const how = [
    t("how1", { min: Math.min(...worth), max: Math.max(...worth), normal: PRIORITY_TOKEN_VALUES.normal }),
    t("how2"),
    t("how3", { creator: CREATOR_BONUS_TOKENS, approver: APPROVER_BONUS_TOKENS }),
    t("how4", { rate: PHASE_BONUS_RATE, confirmed: PHASE_BONUS_RATE_CONFIRMED }),
  ];
  return (
    <div data-tokens className={ROOM}>
      <RoomTop title={t("tokens")} lead={t("tokensLead")} />
      <Part title={t("give")}>
        <ul className="m-0 mt-2 max-w-[62ch] list-disc space-y-2 pl-5 text-[17px] leading-relaxed">
          <li>{t("giveVote")}</li>
          <li>{t("giveObject")}</li>
          <li>{t(isCommercialLegalType(d.project.legalType) ? "giveShare" : "giveNoShare")}</li>
        </ul>
      </Part>
      <Part title={t("who")}>
        {list.length === 0 ? <p className="m-0 mt-3 border-t border-dark-slate/15 pt-4 text-[17px]">{t("noTokens")}</p> : (
          <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
            {list.map((h) => {
              const u = people.get(h.userId), name = u?.name ?? t("someone");
              return (
                <li key={h.userId} className="flex items-center gap-4 py-3.5">
                  <Face name={name} image={u?.image ?? null} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 flex items-baseline justify-between gap-4 text-[17px] font-semibold"><span className="min-w-0 break-words">{h.userId === me ? t("you", { name }) : name}</span><span className="shrink-0">{num(h.tokens)}</span></p>
                    {h.pct === null ? <p className="m-0 text-[15px] text-dark-slate/85">{t("noVoice")}</p> : (
                      <>
                        <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[var(--t)]"><span className="block h-full rounded-full bg-[var(--c)]" style={{ width: `${Math.max(1, h.pct)}%` }} /></span>
                        <p className="m-0 mt-1 text-[15px] text-dark-slate/85">{t("pct", { pct: num(h.pct) })}{!d.team.has(h.userId) && ` · ${t("wasHere")}`}</p>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Part>
      <WorkspaceAside title={t("how")} orInline>
        <InlineTitle>{t("how")}</InlineTitle>
        <ul className="m-0 mt-2 max-w-[62ch] list-disc space-y-3 pl-5 text-[17px] leading-relaxed">{how.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="m-0 mt-4 text-[17px]"><Link href={`/projects/${slug}/tasks`} className={LINKED}>{t("toTasks")}</Link></p>
      </WorkspaceAside>
    </div>
  );
}
