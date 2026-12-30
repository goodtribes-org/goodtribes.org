"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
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

export async function confirmRethink(id: string): Promise<{ ok: boolean; error?: string }> {
  const userId = (await auth())?.user?.id;
  if (!userId || typeof id !== "string") return { ok: false, error: "not_allowed" };
  const res = await readRethink(userId, id);
  if (res.ok) revalidatePath(`/projects/${res.slug}`, "layout");
  return res.ok ? { ok: true } : res;
}
