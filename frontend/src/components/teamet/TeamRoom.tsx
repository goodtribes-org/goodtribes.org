import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { MAIN } from "@/components/resan/styles";
import SideRows from "@/components/workspace/SideRows";
import { prisma } from "@/lib/prisma";
import { skillName } from "@/lib/skillNames";
import { loadTeamRoom } from "@/lib/teamRoom";
import { teamOrder } from "@/lib/teamRoomRules";
import Face from "./Face";
import PersonBody from "./PersonBody";

const ROLE: Record<string, "founder" | "leader" | "member"> = { FOUNDER: "founder", ADMIN: "leader" };

// Vi som är med in one place (#1073): the people and who we are looking for;
// the person opened stands to the right.
export default async function TeamRoom({ slug }: { slug: string }) {
  const [locale, t, tNeed, tVeto, session] = await Promise.all([getLocale(), getTranslations("OnePlace.people"), getTranslations("ProjectNeeds"), getTranslations("FounderVeto"), auth()]);
  const me = session?.user?.id ?? null;
  const d = await loadTeamRoom(slug, me);
  if (!d) notFound();
  const { project, lead, member } = d;
  const asking = lead ? await prisma.projectJoinRequest.count({ where: { projectId: project.id, status: "pending" } }) : 0;
  const asked = me && !member ? await prisma.projectJoinRequest.count({ where: { projectId: project.id, userId: me, status: "pending" } }) : 0;
  const since = (x: Date) => x.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const team = teamOrder(project.members);
  const base = `/projects/${slug}`;
  const rows = team.map(({ user: u, role, joinedAt, mayApproveOwn }) => {
    const line = `${t(ROLE[role] ?? "member")} · ${t("since", { date: since(joinedAt) })}`;
    const name = u.name ?? t("someone"), mine = u.id === me;
    return {
      id: u.id,
      title: mine ? t("you", { name }) : name,
      text: line,
      meta: u.showProfile && u.skills.length > 0 ? u.skills.slice(0, 3).map((s) => skillName(s.skill.name, locale)).join(", ") : undefined,
      image: <Face name={name} image={u.image} />,
      body: <PersonBody slug={slug} person={u} line={line} work={d.work(u.id)} me={mine} write={member && !mine && !d.agents.has(u.id)} role={lead && !mine} own={(member || lead) && !d.agents.has(u.id) && (mayApproveOwn || u.id === project.ownerId)} />,
    };
  });
  return (
    <div data-team className={ROOM}>
      <RoomTop title={t("team")} lead={t("teamLead", { count: team.length, followers: project.members.length - team.length })} />
      {asking > 0 && <p className="m-0 mt-6 border-l-[5px] border-[var(--c)] py-0.5 pl-4 text-[17px]"><Link href={`${base}/members`} className={LINKED}>{t("asking", { count: asking })}</Link></p>}
      <div className="mt-6"><SideRows groups={[{ rows, empty: t("nobody") }]} /></div>
      {d.earlier.length > 0 && <p className="m-0 mt-4 text-[17px]"><Link href={`${base}/alumni`} className={LINKED}>{t("earlierLink", { count: d.earlier.length })}</Link></p>}

      {(project.neededSkills.length > 0 || lead) && (
        <Part title={t("needs")} lead={project.neededSkills.length > 0 ? undefined : t("needsNone")}>
          {project.neededSkills.length > 0 && (
            <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
              {project.neededSkills.map((n) => (
                <li key={n.skill.id} className="py-3.5 text-[17px]">
                  <b className="font-semibold">{skillName(n.skill.name, locale)}</b>
                  {(n.form || n.duration) && <span className="text-dark-slate/85"> · {[n.form && tNeed(`form_${n.form}`), n.duration && tNeed(`duration_${n.duration}`)].filter(Boolean).join(", ")}</span>}
                  {n.note && <span className="mt-0.5 block max-w-[62ch] break-words">{n.note}</span>}
                </li>
              ))}
            </ul>
          )}
          {lead && <p className="m-0 mt-4 text-[17px]"><Link href={`${base}/members`} className={LINKED}>{t(project.neededSkills.length > 0 ? "needsChange" : "needsWrite")}</Link></p>}
        </Part>
      )}
      {lead ? (
        <Link href={`${base}/members#bjud-in`} className={`${MAIN} mt-7`}>{t("invite")}</Link>
      ) : !member && (
        <Part title={t("join")} lead={t(asked ? "joinAsked" : "joinText")}>
          {!asked && <Link href={`${base}#ga-med`} className={`${MAIN} mt-4`}>{t("joinGo")}<ArrowRight aria-hidden className="h-5 w-5" /></Link>}
        </Part>
      )}
      <Part title={t("decide")}><p className="m-0 mt-1 max-w-[62ch] text-[17px] leading-relaxed" data-founder-veto={project.founderVeto}>{tVeto(`decide.${project.founderVeto}`)}</p></Part>
    </div>
  );
}
