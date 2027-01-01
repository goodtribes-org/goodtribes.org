import { getTranslations } from "next-intl/server";
import HelpersToInvite from "@/app/[locale]/projects/[slug]/(workspace)/members/HelpersToInvite";
import NeedsEditor, { type NeedRow } from "@/app/[locale]/projects/[slug]/(workspace)/members/NeedsEditor";
import { LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import Face from "@/components/teamet/Face";
import { Link } from "@/i18n/navigation";
import { agentUserIds } from "@/lib/aiAgents";
import type { ProjectRole } from "@/lib/authz";
import type { HelperToInvite } from "@/lib/firstTasks";
import { toProxyUrl } from "@/lib/storageUrl";
import { teamOrder } from "@/lib/teamRoomRules";
import { mayGiveOwnApproval } from "@/lib/ownApprovalRules";
import OneThing, { type Thing } from "./OneThing";
import { Invite, PersonRole } from "./roles";

type Member = { role: ProjectRole; mayApproveOwn: boolean; joinedAt: Date; user: { id: string; name: string | null; image: string | null; email: string } };

// Medlemmar och roller in one place (#1073). Those who ask to join are
// answered in Väntar på mig, so there is one place for that.
export default async function RolesRoom({ project, me, siteAdmin, mayFound, asking, members, needs, helpers, helper }: { project: { id: string; slug: string; ownerId: string }; me: string; siteAdmin: boolean; mayFound: boolean; asking: number; members: Member[]; needs: NeedRow[]; helpers: HelperToInvite[]; helper: string | null }) {
  const [t, tTeam, tSet, agents] = await Promise.all([getTranslations("OnePlace.roles"), getTranslations("OnePlace.people"), getTranslations("OnePlace.settings"), agentUserIds()]);
  const { id, slug } = project;
  const team = teamOrder(members), followers = members.filter((m) => m.role === "FOLLOWER");
  const mayGive = mayGiveOwnApproval({ actorId: me, ownerId: project.ownerId, ownerIsAgent: agents.has(project.ownerId), actorIsSiteAdmin: siteAdmin });
  const person = (m: Member): Thing => {
    const name = m.user.name ?? tTeam("someone"), self = m.user.id === me;
    // Who approves this person's own tasks (#1113): the founder decides.
    const owner = m.user.id === project.ownerId, human = !agents.has(m.user.id);
    const own = !human || m.role === "FOLLOWER" ? null : { owner, has: owner || m.mayApproveOwn, mayChange: !owner && mayGive };
    const role = m.role === "FOUNDER" ? tTeam("founder") : t(m.role === "ADMIN" ? "ADMIN" : m.role === "FOLLOWER" ? "follower" : "MEMBER");
    return {
      id: `person-${m.user.id}`,
      title: self ? tTeam("you", { name }) : name,
      now: own?.has ? `${role}. ${t("ownNow")}` : role,
      image: <Face name={name} image={m.user.image ? toProxyUrl(m.user.image) : null} size={48} />,
      body: <PersonRole projectId={id} slug={slug} userId={m.user.id} name={name} email={m.user.email} role={m.role} self={self} mayFound={mayFound} person={human} own={own} />,
    };
  };
  const things: Thing[] = [
    { id: "bjud-in", title: t("invite"), body: <Invite projectId={id} slug={slug} /> },
    ...(helpers.length > 0 ? [{ id: "har-hjalpt", title: t("helpers"), now: t("helpersNow", { count: helpers.length }), body: <HelpersToInvite projectId={id} helpers={helpers} highlight={helper} /> }] : []),
    { id: "vi-soker", title: t("needs"), now: needs.length ? needs.map((n) => n.name).join(", ") : tSet("skillsCount", { count: 0 }), body: <NeedsEditor slug={slug} needs={needs} /> },
  ];
  return (
    <div data-setting-room className={ROOM}>
      <RoomTop title={t("title")} lead={t("lead")} />
      {asking > 0 && <p className="m-0 mt-6 border-l-[5px] border-[var(--c)] py-0.5 pl-4 text-[17px]"><Link href={`/projects/${slug}/inkorg`} className={LINKED}>{t("asking", { count: asking })}</Link></p>}
      <OneThing things={things} first={helper && helpers.length > 0 ? "har-hjalpt" : undefined} />
      <Part title={t("people")} lead={t("peopleLead")}><OneThing things={team.map(person)} /></Part>
      {followers.length > 0 && <Part title={t("followers")}><OneThing things={followers.map(person)} /></Part>}
    </div>
  );
}
