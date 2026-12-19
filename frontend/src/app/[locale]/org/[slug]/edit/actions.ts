"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { slugify } from "@/lib/slugify";
import { indexDocuments, deleteDocument } from "@/lib/meili";
import { isTranslationLocale } from "@/lib/translationLocales";


export async function updateOrg(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const orgId = formData.get("orgId") as string;
  const name = (formData.get("name") as string).trim();
  const description = (formData.get("description") as string | null)?.trim() || null;
  const imageUrl = (formData.get("imageUrl") as string | null)?.trim() || null;
  const isPublic = formData.get("isPublic") === "on";
  const category = (formData.get("category") as string | null)?.trim() || null;
  const country = (formData.get("country") as string | null)?.trim() || null;
  const skillIds = formData.getAll("skillIds") as string[];

  const existing = await prisma.organisation.findUnique({
    where: { id: orgId },
    select: { ownerId: true, name: true, slug: true },
  });
  if (!existing || existing.ownerId !== session.user.id) redirect("/org");

  let slug = existing.slug;
  if (name !== existing.name) {
    const baseSlug = slugify(name);
    for (let attempt = 0; attempt <= 4; attempt++) {
      const candidate = attempt === 0 ? baseSlug : `${baseSlug}-${attempt}`;
      const conflict = await prisma.organisation.findUnique({ where: { slug: candidate } });
      if (!conflict || conflict.id === orgId) {
        slug = candidate;
        break;
      }
      if (attempt === 4) throw new Error("Kunde inte generera ett unikt slug");
    }
  }

  await prisma.organisation.update({
    where: { id: orgId },
    data: { name, slug, description, imageUrl, isPublic, category, country },
  });

  await prisma.$transaction([
    prisma.organisationSkill.deleteMany({ where: { organisationId: orgId } }),
    ...(skillIds.length > 0
      ? [prisma.organisationSkill.createMany({
          data: skillIds.map((skillId) => ({ organisationId: orgId, skillId })),
          skipDuplicates: true,
        })]
      : []),
  ]);

  // Keep Meilisearch in sync — remove old slug entry if slug changed
  if (existing.slug !== slug) {
    void deleteDocument("orgs", `org-${existing.slug}`);
  }
  if (isPublic) {
    void indexDocuments("orgs", [{
      id: `org-${slug}`,
      type: "org",
      title: name,
      description: description ?? "",
      url: `/org/${slug}`,
    }]);
  } else {
    void deleteDocument("orgs", `org-${slug}`);
  }

  revalidatePath(`/org/${slug}`);
  revalidatePath("/org");
  redirect(`/org/${slug}`);
}

export async function deleteOrg(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const orgId = formData.get("orgId") as string;

  const existing = await prisma.organisation.findUnique({
    where: { id: orgId },
    select: { ownerId: true, slug: true },
  });
  if (!existing || existing.ownerId !== session.user.id) redirect("/org");

  await prisma.organisation.delete({ where: { id: orgId } });
  void deleteDocument("orgs", `org-${existing.slug}`);

  redirect("/org");
}

// The organisation's story in another language (#834). Only the owner, like
// updateOrg. An empty text removes the translation, so the page falls back
// to the original.
export async function saveOrgTranslation(orgId: string, locale: string, description: string): Promise<{ ok: true; removed: boolean } | { error: "not_allowed" | "locale" }> {
  const session = await auth();
  const org = await prisma.organisation.findUnique({ where: { id: orgId }, select: { ownerId: true, slug: true } });
  if (!session?.user?.id || !org || org.ownerId !== session.user.id) return { error: "not_allowed" };
  if (!isTranslationLocale(locale)) return { error: "locale" };
  const text = description.trim().slice(0, 10000) || null;
  if (!text) {
    await prisma.organisationTranslation.deleteMany({ where: { organisationId: orgId, locale } });
  } else {
    await prisma.organisationTranslation.upsert({
      where: { organisationId_locale: { organisationId: orgId, locale } },
      create: { organisationId: orgId, locale, description: text },
      update: { description: text },
    });
  }
  revalidatePath(`/org/${org.slug}`);
  return { ok: true, removed: !text };
}
