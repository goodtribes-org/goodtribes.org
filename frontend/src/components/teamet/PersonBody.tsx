import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LINKED } from "@/components/ekonomi/parts";
import { skillName } from "@/lib/skillNames";
import type { TeamPerson, TeamRoomData } from "@/lib/teamRoom";
import { WriteTo } from "./buttons";

const H = "m-0 mt-6 text-[17px] font-semibold";

// One person, opened: what they know and what they have done here (#1073).
// Bio, skills and the link are only for someone who shows their profile.
export default async function PersonBody({ slug, person, line, work, me, write, role, own }: { slug: string; person: TeamPerson; line: string; work: ReturnType<TeamRoomData["work"]>; me: boolean; write: boolean; role: boolean; /** Approves their own tasks (#1113); said to the team. */ own?: boolean }) {
  const [t, locale] = await Promise.all([getTranslations("OnePlace.people"), getLocale()]);
  const open = person.showProfile, name = person.name ?? t("someone"), shown = work.cards.slice(0, 6);
  return (
    <div className="text-[17px] leading-relaxed">
      {/* Under its row it already stands in the row. */}
      <p className="m-0 mt-1 hidden text-[16px] text-dark-slate/85 [#workspace-aside_&]:block">{line}</p>
      {open && person.bio && <p className="m-0 mt-3 max-w-[62ch] whitespace-pre-line break-words">{person.bio}</p>}
      {open && person.skills.length > 0 && <><h3 className={H}>{t("knows")}</h3><p className="m-0 mt-1 max-w-[62ch]">{person.skills.map((s) => skillName(s.skill.name, locale)).join(", ")}</p></>}
      <h3 className={H}>{t("didHere")}</h3>
      <p className="m-0 mt-1">{t("doneCount", { count: work.done })}{work.tokens > 0 && ` ${t("hasTokens", { count: Number(work.tokens.toFixed(1)) })}`}</p>
      {own && <p className="m-0 mt-1" data-own-approval>{t("ownApproval")}</p>}
      {shown.length > 0 && (
        <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {shown.map((c) => <li key={c.id}><Link href={`/projects/${slug}/tasks?card=${c.id}`} className="flex min-h-11 items-center py-2 leading-snug text-dark-slate [overflow-wrap:anywhere] hover:underline">{c.title}</Link></li>)}
        </ul>
      )}
      {work.cards.length > shown.length && <p className="m-0 mt-2 text-[15px] text-dark-slate/85">{t("moreDone", { count: work.cards.length - shown.length })}</p>}
      {me && !open && <p className="m-0 mt-6 max-w-[62ch]">{t("hidden")}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-[16px]">
        {write && <WriteTo userId={person.id} name={name} />}
        {me && <Link href="/profile" className={LINKED}>{t("myProfile")}</Link>}
        {!me && open && <Link href={`/members/${person.id}`} className={LINKED}>{t("profile")}</Link>}
        {role && <Link href={`/projects/${slug}/members`} className={LINKED}>{t("changeRole")}</Link>}
      </div>
    </div>
  );
}
