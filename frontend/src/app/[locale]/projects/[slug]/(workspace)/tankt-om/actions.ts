"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { addReaction } from "@/lib/decisions";
import { prisma } from "@/lib/prisma";
import { readRethink, saveRethink, type RethinkInput, type RethinkResult } from "@/lib/rethinks";

// "Vi har tänkt om" (#1100). The person is always the session's; the rules are in lib/rethinks.ts.

export async function writeRethink(slug: string, input: RethinkInput): Promise<RethinkResult> {
  const userId = (await auth())?.user?.id;
  if (!userId || !input || typeof input !== "object") return { ok: false, error: "not_allowed" };
  const locale = await getLocale();
  const [t, labels] = await Promise.all([getTranslations({ locale, namespace: "Rethink" }), getCanvasFieldLabels(locale)]);
  const res = await saveRethink(userId, slug, input, { title: (fields) => t("decisionTitle", { texts: fields.map((f) => labels[f] ?? f).join(", ") }) });
  if (res.ok) revalidatePath(`/projects/${slug}`, "layout");
  return res;
}

export async function confirmRethink(id: string, me: string): Promise<{ ok: boolean; error?: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof id !== "string") return { ok: false, error: "not_allowed" };
  // Another account since the page was opened: what was read there isn't theirs to confirm.
  if (me !== userId) return { ok: false, error: "account" };
  const res = await readRethink(userId, id);
  if (res.ok) revalidatePath(`/projects/${res.slug}`, "layout");
  return res.ok ? { ok: true } : res;
}

/** "Jag undrar något": an ordinary question to the decision. */
export async function askAboutRethink(id: string, me: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof id !== "string" || typeof text !== "string") return { ok: false, error: "not_allowed" };
  if (me !== userId) return { ok: false, error: "account" };
  const r = await prisma.rethink.findUnique({ where: { id }, select: { decisionId: true, project: { select: { slug: true } } } });
  if (!r) return { ok: false, error: "not_allowed" };
  const res = await addReaction(userId, { decisionId: r.decisionId }, "QUESTION", text);
  if (res.ok) revalidatePath(`/projects/${r.project.slug}`, "layout");
  return { ok: res.ok };
}
