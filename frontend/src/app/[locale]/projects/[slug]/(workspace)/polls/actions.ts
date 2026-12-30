"use server";

import { votesAreValid } from "@/lib/pollRules";
import { announcePollClosed } from "@/lib/cardAwaiting";
import { settleBonusForPoll } from "@/lib/phaseBonus";
import { logToolWork } from "@/lib/toolWork";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { isAgentUserId } from "@/lib/aiAgents";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";


export async function createPoll(formData: FormData, projectSlug: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true },
  });
  if (!project) redirect(`/projects/${projectSlug}`);
  if (!(await isRealMember(project.id, session.user.id))) {
    redirect(`/projects/${projectSlug}/polls`);
  }

  const title = (formData.get("title") as string | null)?.trim() ?? "";
  const description = (formData.get("description") as string | null)?.trim() || null;
  const type = (formData.get("type") as string | null)?.trim() || "yes_no";
  const visibility = (formData.get("visibility") as string | null)?.trim() || "live";
  const isBinding = formData.get("isBinding") === "on";
  const deadlineRaw = (formData.get("deadline") as string | null)?.trim() || null;
  const quorumRaw = (formData.get("quorumPercent") as string | null)?.trim() || null;

  if (!title) return;

  const deadline = deadlineRaw ? new Date(deadlineRaw) : null;
  const quorumPercent = quorumRaw !== null && quorumRaw !== "" ? parseFloat(quorumRaw) : null;

  let options: { label: string; description: string | null; sortOrder: number }[] = [];

  if (type === "yes_no") {
    options = [
      { label: "Ja", description: null, sortOrder: 0 },
      { label: "Nej", description: null, sortOrder: 1 },
    ];
  } else {
    // Parse dynamic options from formData
    let i = 0;
    while (formData.has(`option_label_${i}`)) {
      const label = (formData.get(`option_label_${i}`) as string | null)?.trim() ?? "";
      const desc = (formData.get(`option_description_${i}`) as string | null)?.trim() || null;
      if (label) {
        options.push({ label, description: desc, sortOrder: i });
      }
      i++;
    }
  }

  const poll = await prisma.poll.create({
    data: {
      projectSlug,
      createdById: session.user.id,
      title,
      description,
      type,
      visibility,
      isBinding,
      deadline,
      quorumPercent,
      options: {
        create: options,
      },
    },
  });
  await logToolWork(project.id, session.user.id, "polls");

  revalidatePath(`/projects/${projectSlug}/polls`);
  redirect(`/projects/${projectSlug}/polls/${poll.id}`);
}

export async function castVote(
  pollId: string,
  votes: { optionId: string; weight: number }[],
  projectSlug: string,
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const userId = session.user.id;

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true },
  });
  if (!project) return { error: "Project not found" };
  if (!(await isRealMember(project.id, userId))) {
    return { error: "Not a project member" };
  }

  const poll = await prisma.poll.findUnique({ where: { id: pollId } });
  if (!poll || poll.projectSlug !== projectSlug) return { error: "Poll not found" };
  if (poll.status !== "open") return { error: "Poll is closed" };

  // Check deadline
  if (poll.deadline && new Date() > poll.deadline) {
    return { error: "Poll deadline has passed" };
  }

  // Agents and the stewardship account have no vote (steg 14, #526). They
  // can't sign in either; this keeps it true whatever calls castVote.
  if (await isAgentUserId(userId)) return { error: "Agents have no vote" };

  // Fetch user token balance for this project
  const aggregate = await prisma.tokenLedger.aggregate({
    where: { userId, projectSlug },
    _sum: { tokens: true },
  });
  const tokenBalance = Math.max(aggregate._sum.tokens ?? 0, 1);

  // Each part of the vote is a positive share of one of this poll's own options.
  const own = new Set((await prisma.pollOption.findMany({ where: { pollId }, select: { id: true } })).map((o) => o.id));
  if (!votesAreValid(votes, own)) return { error: "Invalid vote" };

  // Verify total weight does not exceed token balance
  const totalWeight = votes.reduce((sum, v) => sum + v.weight, 0);
  if (totalWeight > tokenBalance) {
    return { error: "Insufficient token balance" };
  }

  // Replace existing votes: delete then create
  await prisma.pollVote.deleteMany({ where: { pollId, userId } });

  if (votes.length > 0) {
    await prisma.pollVote.createMany({
      data: votes.map((v) => ({
        pollId,
        pollOptionId: v.optionId,
        userId,
        tokenWeight: v.weight,
      })),
    });
  }

  revalidatePath(`/projects/${projectSlug}/polls/${pollId}`);
  return { success: true };
}

export async function closePoll(pollId: string, projectSlug: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not logged in" };

  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { id: true },
  });

  if (!project) return { error: "Project not found" };
  if (!(await hasProjectRole(project.id, session.user.id, PROJECT_LEAD_ROLES))) {
    return { error: "Not authorized" };
  }
  if (!(await prisma.poll.count({ where: { id: pollId, projectSlug } }))) return { error: "Poll not found" };

  const poll = await prisma.poll.update({
    where: { id: pollId },
    data: { status: "closed", closedAt: new Date() },
    include: { options: true },
  });

  // A gate vote decides whether the waiting phase bonus is paid (#535).
  await settleBonusForPoll(poll.id);
  // Cards waiting on this vote now have an answer to read (#845).
  await announcePollClosed(poll.id);

  // legal_type_change polls (PRD 4c) drive a linked LegalTypeChangeRequest
  // out of `pending` on close — every other poll type is unaffected.
  if (poll.type === "legal_type_change") {
    const changeRequest = await prisma.legalTypeChangeRequest.findFirst({
      where: { pollId, status: "pending" },
    });
    if (changeRequest) {
      const tally = await prisma.pollVote.groupBy({
        by: ["pollOptionId"],
        where: { pollId },
        _sum: { tokenWeight: true },
      });
      const weightByOption = new Map(tally.map((t) => [t.pollOptionId, t._sum.tokenWeight ?? 0]));
      const yesOption = poll.options.find((o) => o.label === "Ja");
      const noOption = poll.options.find((o) => o.label === "Nej");
      const yesWeight = yesOption ? weightByOption.get(yesOption.id) ?? 0 : 0;
      const noWeight = noOption ? weightByOption.get(noOption.id) ?? 0 : 0;

      await prisma.legalTypeChangeRequest.update({
        where: { id: changeRequest.id },
        data: { status: yesWeight > noWeight ? "approved_by_members" : "rejected_by_members" },
      });
    }
  }

  // profit_distribution polls (PRD 4a Intäktsström 2, Steg 1) drive a linked
  // ProfitDistributionProposal out of `pending` on close, same shape as
  // legal_type_change above.
  if (poll.type === "profit_distribution") {
    const proposal = await prisma.profitDistributionProposal.findFirst({
      where: { pollId, status: "pending" },
    });
    if (proposal) {
      const tally = await prisma.pollVote.groupBy({
        by: ["pollOptionId"],
        where: { pollId },
        _sum: { tokenWeight: true },
      });
      const weightByOption = new Map(tally.map((t) => [t.pollOptionId, t._sum.tokenWeight ?? 0]));
      const yesOption = poll.options.find((o) => o.label === "Ja");
      const noOption = poll.options.find((o) => o.label === "Nej");
      const yesWeight = yesOption ? weightByOption.get(yesOption.id) ?? 0 : 0;
      const noWeight = noOption ? weightByOption.get(noOption.id) ?? 0 : 0;

      await prisma.profitDistributionProposal.update({
        where: { id: proposal.id },
        data: { status: yesWeight > noWeight ? "approved_by_members" : "rejected_by_members" },
      });
    }
  }

  revalidatePath(`/projects/${projectSlug}/polls`);
  revalidatePath(`/projects/${projectSlug}/polls/${pollId}`);
  revalidatePath(`/projects/${projectSlug}/legal-type`);
  revalidatePath(`/projects/${projectSlug}/profit-distribution`);
  return { success: true };
}
