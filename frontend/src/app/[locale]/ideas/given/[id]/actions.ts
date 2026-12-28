"use server";

import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { markChecklistDone } from "@/app/[locale]/projects/[slug]/guide/actions";
import type { OwnDraft } from "@/lib/draftLimit";
import { addThought, startFromGivenDream } from "@/lib/givenDreams";
import { MAX_THOUGHT, cleanText, givenDreamHref } from "@/lib/givenDreamRules";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { DraftLimitError, listOwnDrafts } from "@/lib/projectVisibility";
import { prisma } from "@/lib/prisma";
import { guardSocialAction } from "@/lib/socialActionGuard";

export async function writeThought(dreamId: string, text: string): Promise<{ ok: true } | { error: "login" | "gone" | "wait" }> {
  const { user } = (await auth()) ?? {};
  if (!user?.id) return { error: "login" };
  if (!(await guardSocialAction(user.id, "comment")).ok) return { error: "wait" };
  const id = await addThought(dreamId, { id: user.id, name: user.name }, text);
  if (!id) return { error: "gone" };
  await runProactiveModeration({ targetType: "GivenDreamThought", targetId: id, authorId: user.id, text: cleanText(text, MAX_THOUGHT), url: givenDreamHref(dreamId) });
  revalidatePath(`/${await getLocale()}${givenDreamHref(dreamId)}`);
  return { ok: true };
}

/** One's own words can always be taken back. */
export async function removeThought(thoughtId: string): Promise<void> {
  const userId = (await auth())?.user?.id;
  if (!userId) return;
  const row = await prisma.givenDreamThought.findFirst({ where: { id: thoughtId, authorId: userId }, select: { id: true, dreamId: true } });
  if (!row) return;
  await prisma.givenDreamThought.delete({ where: { id: row.id } });
  revalidatePath(`/${await getLocale()}${givenDreamHref(row.dreamId)}`);
}

export async function startProject(dreamId: string): Promise<{ slug: string } | { draftLimit: OwnDraft[] } | { error: "login" | "gone" | "wait" }> {
  const userId = (await auth())?.user?.id;
  if (!userId) return { error: "login" };
  if (!(await guardSocialAction(userId, "post")).ok) return { error: "wait" };
  try {
    const project = await startFromGivenDream(dreamId, userId);
    if (!project) return { error: "gone" };
    await markChecklistDone(project.id, "dream_defined", userId);
    return { slug: project.slug };
  } catch (e) {
    if (e instanceof DraftLimitError) return { draftLimit: await listOwnDrafts(userId) };
    throw e;
  }
}
