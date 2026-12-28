import type { ProjectRole } from "@prisma/client";
import { agentUserIds, isAgentUserId } from "@/lib/aiAgents";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { cleanText } from "@/lib/givenDreamRules";
import { type MoneyPageData, type MoneyRow, type PostError, approved, readPost, totals } from "@/lib/moneyRules";
import { createNotification } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Ekonomisidorna (Niklas 2026-12-25): see prisma/schema/money.prisma.
// `projectId` null is the foundation's own page, kept by the site admins.

type Access = { team: boolean; mayWrite: boolean };
/** The team approves and sees who got paid; its leads write. Site admins have no way in to a project's: only the team sees names (Niklas). */
async function access(projectId: string | null, userId: string | null): Promise<Access> {
  if (!userId || (await isAgentUserId(userId))) return { team: false, mayWrite: false };
  if (!projectId) {
    const admin = await isSiteAdmin(userId);
    return { team: admin, mayWrite: admin };
  }
  const role = await getProjectRole(projectId, userId);
  return { team: !!role && role !== "FOLLOWER", mayWrite: isLeadRole(role) };
}

const todayInSweden = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
const href = (slug: string | null, id?: string) => `${slug ? `/projects/${slug}` : ""}/ekonomi${id ? `#${id}` : ""}`;

async function people(projectId: string | null) {
  const agents = [...(await agentUserIds())];
  if (!projectId) return prisma.user.findMany({ where: { siteRole: { in: ["ADMIN", "OWNER"] }, deletedAt: null, id: { notIn: agents } }, select: { id: true, name: true } });
  const rows = await prisma.projectMember.findMany({ where: { projectId, role: { not: "FOLLOWER" }, userId: { notIn: agents } }, orderBy: { joinedAt: "asc" }, select: { role: true, user: { select: { id: true, name: true } } } });
  return rows.map((r) => ({ ...r.user, role: r.role }));
}

export async function loadMoney(projectId: string | null, userId: string | null, someone: string): Promise<MoneyPageData> {
  const { team, mayWrite } = await access(projectId, userId);
  const [posts, campaign, members] = await Promise.all([
    prisma.moneyPost.findMany({
      where: { projectId, ...(team ? {} : { status: "POSTED" }) },
      orderBy: [{ day: "desc" }, { createdAt: "desc" }],
      include: {
        approvals: { select: { userId: true } },
        payees: { select: { userId: true, amount: true, user: { select: { name: true } } } },
        fixedBy: { select: { id: true, status: true } },
        fixes: { select: { payees: { select: { userId: true } } } },
        questions: { where: { hiddenAt: null }, orderBy: { createdAt: "asc" }, select: { id: true, text: true, createdAt: true, authorId: true, answer: true, author: { select: { name: true } }, answeredBy: { select: { name: true } } } },
      },
    }),
    projectId ? prisma.fundingCampaign.findUnique({ where: { projectId }, select: { id: true, title: true, description: true, currency: true, pledges: { select: { amount: true, userId: true, createdAt: true } }, expenses: { select: { id: true, title: true, description: true, amount: true, date: true, receiptUrl: true } } } }) : null,
    mayWrite && projectId ? people(projectId) : [],
  ]);
  const plain = { ledTo: null, waiting: false, mayApprove: false, mayRemove: false, approvals: 0, approvedBy: null, fixesId: null, fixedById: null, toPeople: false, payees: null, campaign: true, questions: [] };
  // What the fundraiser already holds is on the page too, or the two would say different things.
  const inKronor = campaign?.currency === "SEK" ? campaign : null;
  const fromCampaign: MoneyRow[] = inKronor ? [
    ...(inKronor.pledges.length ? [{ ...plain, id: "insamling", kind: "IN" as const, title: inKronor.title, why: "", paperUrl: null, amount: inKronor.pledges.reduce((n, p) => n + p.amount, 0), day: new Date(Math.max(...inKronor.pledges.map((p) => p.createdAt.getTime()))).toISOString().slice(0, 10) }] : []),
    ...inKronor.expenses.map((e) => ({ ...plain, id: `utgift-${e.id}`, kind: "ACTIVITIES" as const, title: e.title, why: e.description ?? "", paperUrl: null, amount: -e.amount, day: e.date.toISOString().slice(0, 10) })),
  ] : [];
  const approvers = team ? new Map((await prisma.user.findMany({ where: { id: { in: posts.flatMap((p) => p.approvals.map((a) => a.userId)) } }, select: { id: true, name: true } })).map((u) => [u.id, u])) : null;
  const name = (u: { name: string | null } | null) => u?.name?.trim() || someone;
  const rows: MoneyRow[] = [
    ...posts.map((p): MoneyRow => {
      const waiting = p.status === "WAITING";
      return {
        id: p.id, kind: p.kind, day: p.day.toISOString().slice(0, 10), title: p.title, why: p.why, amount: p.amount, paperUrl: p.paperUrl, ledTo: p.ledTo,
        waiting,
        mayApprove: waiting && team && !p.approvals.some((a) => a.userId === userId) && ![...p.payees, ...(p.fixes?.payees ?? [])].some((x) => x.userId === userId),
        mayRemove: waiting && (mayWrite || p.createdById === userId),
        approvals: waiting ? p.approvals.length : 0,
        approvedBy: approvers && p.approvals.length ? p.approvals.map((a) => name(approvers.get(a.userId) ?? null)) : null,
        fixesId: p.fixesId,
        fixedById: p.fixedBy && (team || p.fixedBy.status === "POSTED") ? p.fixedBy.id : null,
        toPeople: p.kind === "WORK",
        payees: team && p.payees.length ? p.payees.map((x) => ({ name: name(x.user), amount: x.amount })) : null,
        campaign: false,
        questions: p.questions.map((q) => ({ id: q.id, who: name(q.author), mine: q.authorId === userId, at: q.createdAt.toISOString(), text: q.text, answer: q.answer ? { who: name(q.answeredBy), text: q.answer } : null })),
      };
    }),
    ...fromCampaign,
  ].sort((a, b) => b.day.localeCompare(a.day));
  return { projectId, rows, totals: totals(rows.filter((r) => !r.waiting), projectId), team, mayWrite, members: members.map((m) => ({ id: m.id, name: name(m) })), me: userId };
}

/** Is there anything to read? The page is only linked to when there is. */
export async function hasMoney(projectId: string | null): Promise<boolean> {
  if (await prisma.moneyPost.findFirst({ where: { projectId, status: "POSTED" }, select: { id: true } })) return true;
  return !!projectId && !!(await prisma.fundingCampaign.findFirst({ where: { projectId, currency: "SEK", OR: [{ pledges: { some: {} } }, { expenses: { some: {} } }] }, select: { id: true } }));
}

const projectOf = (projectId: string | null) => (projectId ? prisma.project.findUnique({ where: { id: projectId }, select: { slug: true, title: true } }) : null);

async function askTeamToApprove(projectId: string | null, postId: string, title: string, except: string[]) {
  const [project, team] = await Promise.all([projectOf(projectId), people(projectId)]);
  await Promise.all(team.filter((m) => !except.includes(m.id)).map((m) => createNotification({ userId: m.id, type: "money_needs_approval", title: `Titta på en rad i ${project ? `ekonomin för ${project.title}` : "stiftelsens ekonomi"}`, body: `${title}. Den syns för alla när två har godkänt den.`, url: href(project?.slug ?? null, postId) })));
}

type Written = { id: string; waiting: boolean };
/** Money in is out at once. Money out waits for two people; whoever writes it is one of them if none of it goes to them. */
export async function writePost(projectId: string | null, userId: string, raw: Record<string, unknown>): Promise<Written | { error: PostError | "not_allowed" }> {
  if (!(await access(projectId, userId)).mayWrite) return { error: "not_allowed" };
  const read = readPost(raw, projectId, todayInSweden());
  if ("error" in read) return read;
  const { payees, gainsNothing, kr, day, ...post } = read.post;
  if (payees.length) {
    const team = new Set((await people(projectId)).map((m) => m.id));
    if (payees.some((p) => !team.has(p.userId))) return { error: "payees" };
  }
  const isIn = post.kind === "IN";
  const counts = !isIn && gainsNothing && !payees.some((p) => p.userId === userId);
  const row = await prisma.moneyPost.create({
    data: {
      ...post, projectId, day: new Date(`${day}T00:00:00Z`), amount: isIn ? kr : -kr, createdById: userId,
      ...(isIn ? { status: "POSTED", postedAt: new Date() } : {}),
      payees: { create: payees },
      ...(counts ? { approvals: { create: { userId } } } : {}),
    },
  });
  if (!isIn) {
    const project = await projectOf(projectId);
    // Whoever gets the money is told before anyone else sees the row.
    await Promise.all(payees.filter((p) => p.userId !== userId).map((p) => createNotification({ userId: p.userId, type: "money_to_you", title: `Du står som mottagare av pengar i ${project?.title ?? "GoodTribes"}`, body: "Teamet ser vem som får vad. Utanför teamet syns bara summan. Säg till om något inte stämmer.", url: href(project?.slug ?? null, row.id) })));
    await askTeamToApprove(projectId, row.id, row.title, [userId, ...payees.map((p) => p.userId)]);
  }
  return { id: row.id, waiting: !isIn };
}

/** The same row the other way round, so nothing is ever taken away. It waits for two people as well. */
export async function correctPost(postId: string, userId: string, why: unknown, gainsNothing: boolean): Promise<Written | { error: "not_allowed" | "why" | "taken" }> {
  const post = await prisma.moneyPost.findUnique({ where: { id: postId }, include: { fixedBy: { select: { id: true } }, payees: { select: { userId: true } } } });
  if (!post || post.status !== "POSTED" || !(await access(post.projectId, userId)).mayWrite) return { error: "not_allowed" };
  if (post.fixedBy || post.fixesId) return { error: "taken" };
  const text = cleanText(why, 1000);
  if (!text) return { error: "why" };
  const counts = gainsNothing && !post.payees.some((p) => p.userId === userId);
  try {
    const row = await prisma.moneyPost.create({ data: { projectId: post.projectId, kind: post.kind, day: new Date(`${todayInSweden()}T00:00:00Z`), title: post.title, why: text, amount: -post.amount, createdById: userId, fixesId: post.id, ...(counts ? { approvals: { create: { userId } } } : {}) } });
    await askTeamToApprove(post.projectId, row.id, row.title, [userId]);
    return { id: row.id, waiting: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { error: "taken" };
    throw e;
  }
}

/** One lock per row, so two people at the same moment are counted as two. */
export async function approvePost(postId: string, userId: string): Promise<"posted" | "waiting" | "not_allowed"> {
  const post = await prisma.moneyPost.findUnique({ where: { id: postId }, select: { projectId: true } });
  if (!post || !(await access(post.projectId, userId)).team) return "not_allowed";
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MoneyPost" WHERE id = ${postId} FOR UPDATE`;
    const now = await tx.moneyPost.findUnique({ where: { id: postId }, select: { status: true, payees: { select: { userId: true } }, fixes: { select: { payees: { select: { userId: true } } } }, approvals: { select: { userId: true } } } });
    if (!now || now.status !== "WAITING") return "not_allowed";
    const gets = [...now.payees, ...(now.fixes?.payees ?? [])];
    if (gets.some((p) => p.userId === userId)) return "not_allowed";
    await tx.moneyApproval.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId }, update: {} });
    if (!approved([...now.approvals, { userId }], gets)) return "waiting";
    await tx.moneyPost.update({ where: { id: postId }, data: { status: "POSTED", postedAt: new Date() } });
    return "posted";
  });
}

/** Only while it waits: nobody outside has seen it yet. */
export async function removeWaiting(postId: string, userId: string): Promise<boolean> {
  const post = await prisma.moneyPost.findUnique({ where: { id: postId }, select: { projectId: true, createdById: true } });
  if (!post) return false;
  const { team, mayWrite } = await access(post.projectId, userId);
  if (!mayWrite && !(team && post.createdById === userId)) return false;
  return (await prisma.moneyPost.deleteMany({ where: { id: postId, status: "WAITING" } })).count === 1;
}

export async function sayWhatItLedTo(postId: string, userId: string, raw: unknown): Promise<boolean> {
  const post = await prisma.moneyPost.findUnique({ where: { id: postId }, select: { projectId: true } });
  if (!post || !(await access(post.projectId, userId)).mayWrite) return false;
  await prisma.moneyPost.update({ where: { id: postId }, data: { ledTo: cleanText(raw, 1000) || null } });
  return true;
}

/** Anyone logged in may ask about a row everyone can see. The ones who can answer are told. */
export async function askAbout(postId: string, author: { id: string; name?: string | null }, raw: unknown): Promise<{ id: string; url: string } | null> {
  const text = cleanText(raw, 1000);
  const post = text && (await prisma.moneyPost.findFirst({ where: { id: postId, status: "POSTED" }, select: { projectId: true, title: true } }));
  if (!post) return null;
  if (post.projectId && !(await prisma.project.findFirst({ where: { AND: [{ id: post.projectId }, PUBLIC_PROJECT_WHERE] }, select: { id: true } })) && !(await access(post.projectId, author.id)).team) return null;
  const q = await prisma.moneyQuestion.create({ data: { postId, authorId: author.id, text } });
  const [project, team] = await Promise.all([projectOf(post.projectId), people(post.projectId)]);
  const url = href(project?.slug ?? null, postId);
  const answerers = team.filter((m) => m.id !== author.id && (!post.projectId || ("role" in m && isLeadRole(m.role as ProjectRole))));
  await Promise.all(answerers.map((m) => createNotification({ userId: m.id, type: "money_question", title: `${author.name?.trim() || "Någon"} undrar över ${post.title}`, body: text.slice(0, 200), url })));
  return { id: q.id, url };
}

export async function answerQuestion(questionId: string, userId: string, raw: unknown): Promise<boolean> {
  const text = cleanText(raw, 2000);
  const q = await prisma.moneyQuestion.findUnique({ where: { id: questionId }, select: { authorId: true, post: { select: { id: true, title: true, projectId: true } } } });
  if (!text || !q || !(await access(q.post.projectId, userId)).mayWrite) return false;
  const { count } = await prisma.moneyQuestion.updateMany({ where: { id: questionId, answer: null }, data: { answer: text, answeredById: userId, answeredAt: new Date() } });
  if (!count) return false;
  if (q.authorId !== userId) await createNotification({ userId: q.authorId, type: "money_answer", title: `Din fråga om ${q.post.title} har fått svar`, body: text.slice(0, 200), url: href((await projectOf(q.post.projectId))?.slug ?? null, q.post.id) });
  return true;
}
