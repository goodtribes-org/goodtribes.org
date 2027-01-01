// Who takes a task to Done, which is also what pays for it (#1113; Niklas,
// 2027-01-01: "Grundaren kan godkänna sina egna arbetsuppgifter och dem som
// hen ger rätt att godkänna sig själv"). Pure, shared by the server, which
// decides, and the board, which only shows.
//
// - A lead approves what others have done, as before.
// - One's own work is approved by someone else, unless one is the founder
//   (Project.ownerId) or has been given the right (ProjectMember.mayApproveOwn).
// - The right is about one's own work only: it makes nobody a lead.
import { computeCardPayees } from "@/lib/payoutMath";

export type Approver = { userId: string; isLead: boolean; /** The founder, or someone the founder gave the right. */ mayOwn: boolean };
export type WorkOnCard = {
  assigneeId: string | null;
  createdById: string;
  forManyFromId?: string | null;
  subtasks?: { completedById?: string | null }[];
};

/** Those the card pays for the work. Nobody yet: whoever wrote the card, who would otherwise approve it unseen. */
export function workersOn(c: WorkOnCard): string[] {
  const paid = computeCardPayees({ tokenValue: 1, subtasks: (c.subtasks ?? []).map((s) => ({ completedById: s.completedById ?? null })), assigneeId: c.assigneeId, forManyFromId: c.forManyFromId });
  return paid.length ? paid.map((p) => p.userId) : [c.createdById];
}

/** True when this person may take the card to Done; otherwise it waits in Review for someone who may. */
export function mayFinish(c: WorkOnCard, me: Approver | null): boolean {
  if (!me) return false;
  const workers = workersOn(c);
  if (me.isLead) return me.mayOwn || !workers.includes(me.userId);
  // Not a lead: only a task that is all theirs, and somebody must have done it.
  return me.mayOwn && c.assigneeId === me.userId && workers.every((id) => id === me.userId);
}

/** Who gives and takes back the right: the founder, or a site admin when one of our agents owns the project. */
export function mayGiveOwnApproval(a: { actorId: string; ownerId: string; ownerIsAgent: boolean; actorIsSiteAdmin: boolean }): boolean {
  return a.ownerIsAgent ? a.actorIsSiteAdmin : a.actorId === a.ownerId;
}
