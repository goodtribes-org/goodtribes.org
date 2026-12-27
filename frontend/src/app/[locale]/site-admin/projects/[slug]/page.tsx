import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import OwnerTransferPanel from "./OwnerTransferPanel";
import StewardshipHistory from "@/components/StewardshipHistory";
import ReleasedDreamPanel from "./ReleasedDreamPanel";
import { getHandoverStatus } from "@/lib/dreamHandover";
import TranslationSuggestPanel from "@/app/[locale]/projects/[slug]/(workspace)/edit/TranslationSuggestPanel";

// Site-admin never needs project membership to reach this page — the
// site-admin/layout.tsx guard already requires isSiteAdmin, and
// transferOwnership() (ownership-actions.ts) already permits a site-admin
// to call it directly, same as an existing founder/lead.
export default async function AdminProjectDetailPage({
  params,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
}) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "SiteAdminProjectDetail" });

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      owner: { select: { id: true, name: true, email: true, image: true } },
      phase: true,
      abandonedAt: true,
      translations: { where: { locale: "en" }, select: { title: true, summary: true, description: true } },
      ownershipInterests: { orderBy: { createdAt: "asc" }, select: { userId: true, message: true, createdAt: true, user: { select: { name: true } } } },
    },
  });
  if (!project) notFound();
  const handover = project.abandonedAt ? await getHandoverStatus(project.id) : null;
  const fmt = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="max-w-2xl mx-auto py-10 px-4">
      <Link href="/site-admin/projects" className="text-xs text-dark-slate/50 hover:text-coral">
        ← {t("backLink")}
      </Link>
      <div className="mt-2 mb-8">
        <h1 className="text-2xl font-bold text-dark-slate">{project.title}</h1>
        <Link href={`/projects/${project.slug}`} className="text-sm text-dark-slate/50 hover:text-coral">
          {t("viewProjectLink")}
        </Link>
      </div>

      {/* A released dream (#618) and where its handover stands (#667). */}
      {project.abandonedAt && handover && (
        <ReleasedDreamPanel
          since={fmt(project.abandonedAt)}
          status={{
            open: handover.open ? { ...handover.open, until: fmt(handover.open.until) } : null,
            founderUntil: handover.founderUntil ? fmt(handover.founderUntil) : null,
            waitingForInterest: handover.waitingForInterest,
          }}
          interested={project.ownershipInterests.map((i) => ({ userId: i.userId, name: i.user.name, message: i.message, at: fmt(i.createdAt) }))}
        />
      )}
      <OwnerTransferPanel slug={project.slug} currentOwner={project.owner} />
      {/* The edit page is for the project's own leads. upsertProjectTranslation
          already lets a site admin save, and a project led by an agent has
          nobody else who can. */}
      <div className="my-8">
        <TranslationSuggestPanel projectId={project.id} existing={project.translations[0] ?? null} />
      </div>
      <StewardshipHistory projectId={project.id} locale={locale} />
    </div>
  );
}
