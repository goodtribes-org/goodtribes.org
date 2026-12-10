import { notFound, permanentRedirect } from "next/navigation";
import type { Locale } from "next-intl";
import { prisma } from "@/lib/prisma";

// Idéflödet went up in the Dröm phase (#620): every idea became a project
// (or pointed to the project that already drove it), so an old link lands
// there with a 308. Whether the visitor may see the project is the
// project's own pages' business (a draft idea is a draft project).
export default async function OldIdeaPage({ params }: { params: Promise<{ locale: Locale; id: string }> }) {
  const { locale, id } = await params;
  const redirect = await prisma.legacyIdeaRedirect.findUnique({ where: { ideaId: id }, select: { project: { select: { slug: true } } } });
  if (!redirect) notFound();
  permanentRedirect(`/${locale}/projects/${redirect.project.slug}`);
}
