"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { hasProjectRole, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { recordHumanEdits } from "@/lib/fieldProvenance";
import { parseProjectInput } from "@/lib/github";
import { invalidateListCache, PROJECTS_LIST_TAG } from "@/lib/listCache";
import { prisma } from "@/lib/prisma";
import { readPart, type SettingsPart } from "@/lib/projectSettingsRules";
import { saveNeededSkills, updateGithubMapping } from "@/lib/projectSettings";
import { syncProjectSearch } from "@/lib/projectTextSave";
import { sanitizeHtml } from "@/lib/sanitizeHtml";

// One part of the settings at a time (#1073). updateProject reads the whole
// long form and empties what is missing from it; this one only touches the
// fields of the part that was saved.
export async function saveProjectPart(slug: string, part: SettingsPart, formData: FormData): Promise<{ ok: true } | { error: "not_allowed" | "title" | "github" }> {
  const session = await auth();
  const userId = session?.user?.id;
  const project = userId ? await prisma.project.findUnique({ where: { slug } }) : null;
  if (!userId || !project || !(await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES))) return { error: "not_allowed" };

  if (part === "skills") await saveNeededSkills(project.id, formData);
  else if (part === "github") {
    // Emptied on purpose is one thing; an address that can't be read must not take the fetched tasks away.
    const raw = ((formData.get("githubProject") as string | null) ?? "").trim();
    if (raw && !parseProjectInput(raw)) return { error: "github" };
    await updateGithubMapping(slug, raw || null);
  } else {
    const read = readPart(part, formData, sanitizeHtml);
    if (!read) return { error: "title" };
    const { orgId, ...data } = read;
    // An organisation one isn't part of can't be picked, only kept.
    if (orgId && orgId !== project.orgId && !(await prisma.organisation.findFirst({ where: { id: orgId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] }, select: { id: true } }))) return { error: "not_allowed" };
    const saved = await prisma.project.update({ where: { slug }, data: { ...data, ...(orgId !== undefined ? { orgId } : {}) } });
    const { slogan: _s, vision: _v, imageUrl: _i, coverImageUrl: _c, logoUrl: _l, ...tracked } = data;
    await recordHumanEdits(project.id, "project", project, tracked, userId);
    syncProjectSearch({ slug, title: saved.title, description: saved.description, phase: saved.phase, sdgGoals: saved.sdgGoals, hiddenAt: saved.hiddenAt, publishedAt: saved.publishedAt });
  }
  invalidateListCache(PROJECTS_LIST_TAG);
  revalidatePath(`/projects/${slug}`, "layout");
  return { ok: true };
}
