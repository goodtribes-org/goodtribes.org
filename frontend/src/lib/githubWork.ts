import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { awardStewardTokens, awardTokens } from "@/lib/tokens";
import { createNotification } from "@/lib/notify";
import { fetchRepoWork, isGithubConfigured } from "@/lib/github";
import { logger } from "@/lib/logger";
import { issueAsWork, parsePayees, pullAsWork, workPayouts, type RawIssue, type RawPull } from "@/lib/githubWorkRules";

// GitHub-arbetet räknas och ger tokens (#927): fetching what a repo has
// finished, paying for it and counting it. Rules in githubWorkRules.ts. Runs
// with the board sync every five minutes (/api/cron/github-sync).

// Read again a little before the last sync, so nothing falls between two.
const OVERLAP_MS = 10 * 60 * 1000;

/** Save what was fetched: finished work is kept, what no longer counts goes. */
export async function saveRepoWork(sourceId: string, fetched: { issues: RawIssue[]; pulls: RawPull[] }): Promise<void> {
  const rows = [...fetched.issues.map((i) => ({ number: i.number, work: issueAsWork(i) })), ...fetched.pulls.map((p) => ({ number: p.number, work: pullAsWork(p) }))];
  const gone = rows.filter((r) => !r.work).map((r) => r.number);
  // A reopened issue, or a PR later tied to one. If it was paid the ledger row
  // stays, and its key keeps it from being paid again when it comes back.
  if (gone.length) await prisma.githubWork.deleteMany({ where: { sourceId, number: { in: gone } } });
  const work = rows.flatMap((r) => (r.work ? [r.work] : []));
  const known = new Map((await prisma.githubWork.findMany({ where: { sourceId, number: { in: work.map((w) => w.number) } }, select: { number: true, paidAt: true } })).map((w) => [w.number, w]));
  await prisma.githubWork.createMany({ data: work.filter((w) => !known.has(w.number)).map((w) => ({ ...w, sourceId })), skipDuplicates: true });
  // Paid work keeps who it paid; only unpaid work follows later changes.
  for (const w of work) if (known.get(w.number)?.paidAt === null) await prisma.githubWork.update({ where: { sourceId_number: { sourceId, number: w.number } }, data: w });
}

/** Fetch a source's work. Never throws: the error is kept on the source. */
export async function syncGithubWork(sourceId: string): Promise<{ ok: boolean; error?: string }> {
  const source = await prisma.githubWorkSource.findUnique({ where: { id: sourceId } });
  if (!source) return { ok: false, error: "not_found" };
  const startedAt = new Date();
  try {
    if (!isGithubConfigured()) throw new Error("GITHUB_PAT is not configured");
    await saveRepoWork(source.id, await fetchRepoWork(source.repo, source.syncedAt ? new Date(source.syncedAt.getTime() - OVERLAP_MS) : null));
    await prisma.githubWorkSource.update({ where: { id: source.id }, data: { syncedAt: startedAt, lastError: null } });
    return { ok: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error("github work sync failed", { sourceId, repo: source.repo, error });
    await prisma.githubWorkSource.update({ where: { id: source.id }, data: { lastError: error.slice(0, 500) } }).catch(() => {});
    return { ok: false, error };
  }
}

/** The project's real members, never an agent: the only ones work can pay. */
export async function payableMembers(projectId: string): Promise<{ id: string; name: string | null }[]> {
  const [members, agents] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId, role: { not: "FOLLOWER" }, user: { deletedAt: null } }, select: { user: { select: { id: true, name: true } } } }),
    agentUserIds(),
  ]);
  return members.map((m) => m.user).filter((u) => !agents.has(u.id));
}

/**
 * Pay a source's unpaid work, once the payout is on. Each piece is claimed
 * (paidAt) in the same transaction as its ledger rows, and every row has a key
 * per project, repo, number and person, so no work is ever paid twice.
 */
export async function payGithubWork(sourceId: string): Promise<{ paid: number; tokens: number }> {
  const source = await prisma.githubWorkSource.findUnique({ where: { id: sourceId }, include: { project: { select: { id: true, slug: true, title: true } } } });
  if (!source?.payFrom) return { paid: 0, tokens: 0 };
  const members = new Set((await payableMembers(source.projectId)).map((m) => m.id));
  const payees = Object.fromEntries(Object.entries(parsePayees(source.payees)).filter(([, id]) => members.has(id)));
  const works = await prisma.githubWork.findMany({ where: { sourceId, paidAt: null }, orderBy: { finishedAt: "asc" } });

  let paid = 0;
  let tokens = 0;
  const perPerson = new Map<string, number>();
  for (const w of works) {
    const payouts = workPayouts(w, payees);
    if (!payouts) continue;
    try {
      const mine = await prisma.$transaction(async (tx) => {
        const claimed = await tx.githubWork.updateMany({ where: { id: w.id, paidAt: null }, data: { paidAt: new Date() } });
        if (!claimed.count) return false;
        for (const p of payouts) {
          const award = {
            projectSlug: source.project.slug,
            tokens: p.tokens,
            reason: `GitHub ${source.repo}#${w.number}: ${w.title}`.slice(0, 500),
            idempotencyKey: `github-work:${source.projectId}:${source.repo.toLowerCase()}#${w.number}:${p.userId ?? "steward"}`,
          };
          if (p.userId) await awardTokens(tx, { ...award, userId: p.userId });
          else await awardStewardTokens(tx, award);
        }
        return true;
      });
      if (!mine) continue;
      paid++;
      for (const p of payouts) {
        tokens += p.tokens;
        if (p.userId) perPerson.set(p.userId, (perPerson.get(p.userId) ?? 0) + p.tokens);
      }
    } catch (err) {
      // Left unpaid, so the next run tries it again.
      logger.error("github work payout failed", { workId: w.id, error: String(err) });
    }
  }
  // One notification per person and run, not one per piece of work.
  for (const [userId, got] of perPerson) {
    await createNotification({ userId, type: "card_tokens_awarded", title: `Du fick ${Math.round(got)} Tribe Tokens för arbete på GitHub i ${source.project.title}`, url: `/projects/${source.project.slug}/tokens` });
  }
  return { paid, tokens };
}

/** Every source: fetch, then pay what is new. Called by the cron. */
export async function runGithubWork(): Promise<{ repo: string; ok: boolean; paid: number }[]> {
  const sources = await prisma.githubWorkSource.findMany({ where: { project: { removedAt: null } }, select: { id: true, repo: true } });
  const out: { repo: string; ok: boolean; paid: number }[] = [];
  for (const s of sources) {
    const { ok } = await syncGithubWork(s.id);
    out.push({ repo: s.repo, ok, paid: (await payGithubWork(s.id)).paid });
  }
  return out;
}

/**
 * A project's finished GitHub work: how much of it isn't already a card on
 * the board (those are counted as cards), and how much each member did.
 */
export async function githubWorkCounts(project: { id: string; slug: string }): Promise<{ extraDone: number; byUser: Map<string, number> }> {
  const sources = await prisma.githubWorkSource.findMany({ where: { projectId: project.id }, select: { repo: true, payees: true, works: { select: { number: true, workers: true } } } });
  const byUser = new Map<string, number>();
  if (sources.length === 0) return { extraDone: 0, byUser };
  const cards = await prisma.kanbanCard.findMany({ where: { projectSlug: project.slug, source: "github", column: "DONE" }, select: { githubRepoName: true, githubNumber: true } });
  const onBoard = new Set(cards.map((c) => `${c.githubRepoName?.toLowerCase()}#${c.githubNumber}`));
  let extraDone = 0;
  for (const s of sources) {
    const payees = parsePayees(s.payees);
    for (const w of s.works) {
      if (!onBoard.has(`${s.repo.toLowerCase()}#${w.number}`)) extraDone++;
      for (const id of new Set(w.workers.map((l) => payees[l]).filter(Boolean))) byUser.set(id, (byUser.get(id) ?? 0) + 1);
    }
  }
  return { extraDone, byUser };
}

/** extraDone per slug for a list of projects. Few projects have a repo, so the rest cost one query together. */
export async function githubExtraDoneBySlug(projects: readonly { id: string; slug: string }[]): Promise<Map<string, number>> {
  if (projects.length === 0) return new Map();
  const connected = new Set((await prisma.githubWorkSource.findMany({ where: { projectId: { in: projects.map((p) => p.id) } }, select: { projectId: true } })).map((s) => s.projectId));
  return new Map(await Promise.all(projects.filter((p) => connected.has(p.id)).map(async (p) => [p.slug, (await githubWorkCounts(p)).extraDone] as const)));
}
