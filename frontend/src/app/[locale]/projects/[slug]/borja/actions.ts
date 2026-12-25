"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canEditProjectContent } from "@/lib/authz";
import { addStoryPart } from "../beratta/actions";
import { confirmStartBox, loadStartQuestions, saveStartBox } from "@/lib/startQuestions";
import { isStartArea, maxStartAnswer } from "@/lib/startQuestionRules";

// One open question at a time after a project is made (#984). Leads (and
// site admins) only. `seen` is the draft the person had in front of them,
// null for none: a draft that arrived meanwhile, or changed, comes back as
// `changed` and is never replaced unseen.

export type StartResult = { ok: true } | { changed: true } | { taken: true } | { error: "forbidden" | "invalid" | "tooLong" };

async function access(slug: string) {
  const userId = (await auth())?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug: String(slug) }, select: { id: true, slug: true, description: true, removedAt: true } });
  if (!project || project.removedAt || !(await canEditProjectContent(project.id, userId))) return null;
  return { userId, project };
}
const refresh = (slug: string) => revalidatePath(`/projects/${slug}`, "layout");

export async function saveStartAnswer(slug: string, area: string, raw: string, seen: string | null): Promise<StartResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  const text = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
  if (!isStartArea(area) || !text) return { error: "invalid" };
  if (text.length > maxStartAnswer(area)) return { error: "tooLong" };
  const now = (await loadStartQuestions(me.project)).questions.find((q) => q.area === area)!;
  // Someone (or a second click) already answered it: their words stay.
  if (now.state === "answered") {
    refresh(slug);
    return now.text === text ? { ok: true } : { taken: true };
  }
  if (area === "why_you") {
    const told = await addStoryPart(slug, { kind: "WHY", text });
    if ("error" in told) return { error: told.error === "tooLong" || told.error === "forbidden" ? told.error : "invalid" };
  } else if (!(await saveStartBox(me.project, area, text, typeof seen === "string" ? seen : null, me.userId))) {
    refresh(slug);
    return { changed: true };
  }
  refresh(slug);
  return { ok: true };
}

/** "Det stämmer": the draft says it right. */
export async function confirmStartAnswer(slug: string, area: string, seen: string): Promise<StartResult> {
  const me = await access(slug);
  if (!me) return { error: "forbidden" };
  if (!isStartArea(area) || area === "why_you" || typeof seen !== "string" || !seen.trim()) return { error: "invalid" };
  const ok = await confirmStartBox(me.project, area, seen, me.userId);
  refresh(slug);
  return ok ? { ok: true } : { changed: true };
}
