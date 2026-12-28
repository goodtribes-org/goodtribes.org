import type { MoneyKind } from "@prisma/client";
import { cleanText } from "@/lib/givenDreamRules";
import { safeExternalUrl } from "@/lib/safeUrl";

// Ekonomisidorna (Niklas 2026-12-25), the pure part.

export const FOUNDATION_KINDS = ["IN", "PROJECTS", "RUNNING"] as const satisfies readonly MoneyKind[];
export const PROJECT_KINDS = ["IN", "ACTIVITIES", "WORK"] as const satisfies readonly MoneyKind[];
export const kindsFor = (projectId: string | null): readonly MoneyKind[] => (projectId ? PROJECT_KINDS : FOUNDATION_KINDS);
export const NEEDED = 2;
export const MAX_KR = 1_000_000_000;

export type Payee = { userId: string; amount: number };
export type PostInput = { kind: MoneyKind; day: string; title: string; why: string; kr: number; paperUrl: string | null; payees: Payee[]; gainsNothing: boolean };
export type PostError = "kind" | "day" | "title" | "why" | "kr" | "paper" | "payees";

/** What a person wrote, checked again on the server. `kr` is always written as a plain figure; the kind says which way it goes. */
export function readPost(raw: Record<string, unknown>, projectId: string | null, today: string): { post: PostInput } | { error: PostError } {
  const kind = kindsFor(projectId).find((k) => k === raw.kind);
  if (!kind) return { error: "kind" };
  const day = String(raw.day ?? "");
  const date = new Date(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day || day > today || day < "2000-01-01") return { error: "day" };
  const title = cleanText(raw.title, 120).replace(/\n/g, " ");
  if (!title) return { error: "title" };
  const why = cleanText(raw.why, 1000);
  if (!why) return { error: "why" };
  const kr = Number(raw.kr);
  if (!Number.isInteger(kr) || kr <= 0 || kr > MAX_KR) return { error: "kr" };
  const paper = cleanText(raw.paperUrl, 1000);
  const paperUrl = safeExternalUrl(paper);
  if (paper && !paperUrl?.startsWith("https://")) return { error: "paper" };
  const payees = kind === "WORK" && Array.isArray(raw.payees) ? raw.payees.map((p: Record<string, unknown>) => ({ userId: String(p?.userId ?? ""), amount: Number(p?.amount) })) : [];
  if (payees.length) {
    const ok = payees.every((p) => p.userId && Number.isInteger(p.amount) && p.amount > 0) && new Set(payees.map((p) => p.userId)).size === payees.length && payees.reduce((n, p) => n + p.amount, 0) === kr;
    if (!ok) return { error: "payees" };
  }
  return { post: { kind, day, title, why, kr, paperUrl, payees, gainsNothing: raw.gainsNothing === true } };
}

/** Two people, and never one who gets the money. */
export const approved = (approvals: { userId: string }[], payees: { userId: string }[]) =>
  new Set(approvals.map((a) => a.userId).filter((id) => !payees.some((p) => p.userId === id))).size >= NEEDED;

export type Totals = { came: number; parts: { kind: MoneyKind; kr: number }[]; left: number };
/** A correction has the kind of the row it corrects, so it takes that row out of the sum. */
export function totals(posts: { kind: MoneyKind; amount: number }[], projectId: string | null): Totals {
  const sum = (k: MoneyKind) => posts.filter((p) => p.kind === k).reduce((n, p) => n + p.amount, 0);
  const came = sum("IN");
  const parts = kindsFor(projectId).filter((k) => k !== "IN").map((kind) => ({ kind, kr: 0 - sum(kind) }));
  return { came, parts, left: came - parts.reduce((n, p) => n + p.kr, 0) };
}

export type MoneyRow = {
  id: string; kind: MoneyKind; day: string; title: string; why: string; amount: number; paperUrl: string | null; ledTo: string | null;
  waiting: boolean; mayApprove: boolean; mayRemove: boolean; approvals: number;
  /** Who approved it, for the ones who look after the money together. */
  approvedBy: string[] | null;
  fixesId: string | null; fixedById: string | null;
  /** Someone in the project got paid. Who, only for the team. */
  toPeople: boolean; payees: { name: string; amount: number }[] | null;
  /** From the project's fundraiser, where it was written before this page existed. */
  campaign: boolean;
  questions: { id: string; who: string; mine: boolean; at: string; text: string; answer: { who: string; text: string } | null }[];
};
export type MoneyPageData = { projectId: string | null; rows: MoneyRow[]; totals: Totals; team: boolean; mayWrite: boolean; members: { id: string; name: string }[]; me: string | null };
