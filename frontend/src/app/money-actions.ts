"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import * as money from "@/lib/money";
import { cleanText } from "@/lib/givenDreamRules";
import type { PostError } from "@/lib/moneyRules";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { guardSocialAction } from "@/lib/socialActionGuard";

// The buttons on the two money pages (components/ekonomi). Every right is
// checked in lib/money.ts, never here or in the browser alone.
const me = async () => (await auth())?.user ?? null;
const fresh = () => {
  revalidatePath("/[locale]/ekonomi", "page");
  revalidatePath("/[locale]/projects/[slug]/ekonomi", "page");
};
export type MoneyError = PostError | "not_allowed" | "taken" | "wait" | "login";

export async function addRow(projectId: string | null, raw: Record<string, unknown>): Promise<{ waiting: boolean } | { error: MoneyError }> {
  const user = await me();
  if (!user?.id) return { error: "login" };
  const r = await money.writePost(projectId, user.id, raw);
  if ("error" in r) return r;
  fresh();
  return { waiting: r.waiting };
}

export async function correctRow(id: string, why: string, gainsNothing: boolean): Promise<{ ok: true } | { error: MoneyError }> {
  const user = await me();
  if (!user?.id) return { error: "login" };
  const r = await money.correctPost(id, user.id, why, gainsNothing === true);
  if ("error" in r) return r;
  fresh();
  return { ok: true };
}

export async function approveRow(id: string): Promise<boolean> {
  const user = await me();
  const r = user?.id ? await money.approvePost(id, user.id) : "not_allowed";
  fresh();
  return r !== "not_allowed";
}

export async function removeRow(id: string): Promise<boolean> {
  const user = await me();
  const ok = !!user?.id && (await money.removeWaiting(id, user.id));
  fresh();
  return ok;
}

export async function saveLedTo(id: string, text: string): Promise<boolean> {
  const user = await me();
  const ok = !!user?.id && (await money.sayWhatItLedTo(id, user.id, text));
  fresh();
  return ok;
}

export async function askRow(id: string, text: string): Promise<{ ok: true } | { error: MoneyError }> {
  const user = await me();
  if (!user?.id) return { error: "login" };
  if (!(await guardSocialAction(user.id, "comment")).ok) return { error: "wait" };
  const q = await money.askAbout(id, { id: user.id, name: user.name }, text);
  if (!q) return { error: "not_allowed" };
  await runProactiveModeration({ targetType: "MoneyQuestion", targetId: q.id, authorId: user.id, text: cleanText(text, 1000), url: q.url });
  fresh();
  return { ok: true };
}

export async function answerRow(questionId: string, text: string): Promise<boolean> {
  const user = await me();
  const ok = !!user?.id && (await money.answerQuestion(questionId, user.id, text));
  fresh();
  return ok;
}
