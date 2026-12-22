"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/authz";
import { payableMembers, payGithubWork, syncGithubWork } from "@/lib/githubWork";
import { parsePayees, parseRepo, workPayouts } from "@/lib/githubWorkRules";

// GitHub-arbetet (#927): a site admin connects a repo, says who is who and
// turns the payout on. Rules in lib/githubWorkRules.ts.

export type GithubWorkResult = { ok: true; paid?: number; tokens?: number } | { ok: false; reason: "project" | "repo" | "member" | "fetch" | "nothing" };

const refresh = () => revalidatePath("/[locale]/site-admin/token-backfill", "page");

export async function addGithubSource(slug: string, repoRaw: string): Promise<GithubWorkResult> {
  await requireAdminSession();
  const repo = parseRepo(repoRaw);
  if (!repo) return { ok: false, reason: "repo" };
  const project = await prisma.project.findUnique({ where: { slug: String(slug).trim() }, select: { id: true } });
  if (!project) return { ok: false, reason: "project" };
  // GitHub ignores case in names, so the same repo is never connected twice.
  const same = await prisma.githubWorkSource.findFirst({ where: { projectId: project.id, repo: { equals: repo, mode: "insensitive" } }, select: { id: true } });
  const source = same ?? (await prisma.githubWorkSource.create({ data: { projectId: project.id, repo }, select: { id: true } }));
  return fetchGithubSource(source.id);
}

export async function fetchGithubSource(id: string): Promise<GithubWorkResult> {
  await requireAdminSession();
  const res = await syncGithubWork(id);
  refresh();
  return res.ok ? { ok: true } : { ok: false, reason: "fetch" };
}

export async function setGithubPayee(id: string, login: string, userId: string): Promise<GithubWorkResult> {
  await requireAdminSession();
  const source = await prisma.githubWorkSource.findUnique({ where: { id }, select: { projectId: true, payees: true } });
  if (!source) return { ok: false, reason: "project" };
  if (userId && !(await payableMembers(source.projectId)).some((m) => m.id === userId)) return { ok: false, reason: "member" };
  const payees = parsePayees(source.payees);
  if (userId) payees[login] = userId;
  else delete payees[login];
  await prisma.githubWorkSource.update({ where: { id }, data: { payees } });
  refresh();
  return { ok: true };
}

export async function startGithubPayout(id: string): Promise<GithubWorkResult> {
  await requireAdminSession();
  const source = await prisma.githubWorkSource.findUnique({ where: { id }, select: { payees: true, works: { where: { paidAt: null }, select: { workers: true, aiAssisted: true } } } });
  if (!source) return { ok: false, reason: "project" };
  const payees = parsePayees(source.payees);
  if (!source.works.some((w) => workPayouts(w, payees))) return { ok: false, reason: "nothing" };
  await prisma.githubWorkSource.update({ where: { id }, data: { payFrom: new Date() } });
  const res = await payGithubWork(id);
  refresh();
  return { ok: true, ...res };
}

export async function stopGithubPayout(id: string): Promise<GithubWorkResult> {
  await requireAdminSession();
  await prisma.githubWorkSource.update({ where: { id }, data: { payFrom: null } });
  refresh();
  return { ok: true };
}
