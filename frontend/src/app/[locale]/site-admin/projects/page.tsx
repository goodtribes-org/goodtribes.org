import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { setProjectHidden } from "./actions";
import DeleteProjectButton from "./DeleteProjectButton";

export default async function AdminProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { locale } = await params;
  const { q } = await searchParams;
  const t = await getTranslations({ locale, namespace: "SiteAdminProjects" });

  const projects = await prisma.project.findMany({
    where: q ? { title: { contains: q, mode: "insensitive" } } : undefined,
    select: {
      slug: true,
      title: true,
      hiddenAt: true,
      removedAt: true,
      _count: { select: { flags: true, members: { where: { role: { not: "FOLLOWER" } } } } },
    },
    orderBy: { title: "asc" },
    take: 50,
  });

  return (
    <div className="max-w-4xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-dark-slate">{t("heading")}</h1>
        <p className="text-sm text-dark-slate/60 mt-1">
          {t("description")}
        </p>
      </div>

      <form className="mb-6">
        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder={t("searchPlaceholder")}
          className="w-full max-w-sm border border-muted-teal/40 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-seagrass"
        />
      </form>

      <div className="border border-muted-teal/30 rounded-xl divide-y divide-muted-teal/15">
        {projects.map((p) => (
          // On a phone the name takes its own line and the status and buttons
          // wrap under it, instead of being drawn on top (sidgranskningen site-admin-projects#1).
          <div key={p.slug} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
              <Link href={`/projects/${p.slug}`} className="block text-sm font-medium text-dark-slate hover:text-coral sm:truncate">
                {p.title}
              </Link>
              <p className="text-xs text-dark-slate/40">
                {t("memberCount", { count: p._count.members })}
                {p._count.flags > 0 && (
                  <span className="ml-2 text-amber-600 font-medium">
                    {t("flagCount", { count: p._count.flags })}
                  </span>
                )}
              </p>
            </div>
            <span className="text-xs text-dark-slate/50">
              {p.removedAt ? t("statusRemoved") : p.hiddenAt ? t("statusHidden") : t("statusPublic")}
            </span>
            <Link
              href={`/site-admin/projects/${p.slug}`}
              className="text-xs font-medium px-2 py-1 rounded-md border border-gray-200 text-dark-slate/70 hover:border-seagrass hover:text-seagrass transition-colors"
            >
              {t("manage")}
            </Link>
            <form
              action={async () => {
                "use server";
                await setProjectHidden(p.slug, !p.hiddenAt);
              }}
            >
              <button
                type="submit"
                className="text-xs font-medium px-2 py-1 rounded-md border border-gray-200 text-dark-slate/70 hover:border-amber-400 hover:text-amber-700 transition-colors"
              >
                {p.hiddenAt ? t("makeVisible") : t("hide")}
              </button>
            </form>
            <DeleteProjectButton slug={p.slug} title={p.title} removed={!!p.removedAt} />
          </div>
        ))}
        {projects.length === 0 && (
          <p className="text-sm text-dark-slate/40 italic p-4">{t("empty")}</p>
        )}
      </div>
    </div>
  );
}
