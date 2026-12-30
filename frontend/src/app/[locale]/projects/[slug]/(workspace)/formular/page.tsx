import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import FormsRoom from "@/components/ledning/FormsRoom";
import { isOnePlace } from "@/lib/featureFlags";
import NewFormForm from "./NewFormForm";

export const dynamic = "force-dynamic";

// Formulär (#477): the project's forms, for leads (and site admins) only.
export default async function FormsPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) notFound();
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();
  if (!((await hasProjectRole(project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId)))) notFound();

  const [forms, t] = await Promise.all([
    prisma.projectForm.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, closedAt: true, _count: { select: { responses: true } } },
    }),
    getTranslations({ locale, namespace: "ProjectForms" }),
  ]);

  if (await isOnePlace(userId)) return <FormsRoom slug={slug} forms={forms.map((f) => ({ id: f.id, title: f.title, closed: f.closedAt !== null, answers: f._count.responses }))} />;

  return (
    <div className="max-w-3xl">
      <WorkspacePageHeader title={t("heading")} description={t("description")} />
      <NewFormForm slug={slug} />
      {forms.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("empty")}</p>
      ) : (
        <ul className="m-0 mt-6 flex list-none flex-col gap-3 p-0">
          {forms.map((f) => (
            <li key={f.id}>
              <Link
                href={`/projects/${slug}/formular/${f.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-[#E4E4DF] bg-white p-4 hover:border-coral/50"
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-dark-slate">{f.title}</span>
                  <span className="text-sm text-dark-slate/55">{t("responses", { count: f._count.responses })}</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${f.closedAt ? "bg-dry-sage/50 text-dark-slate/60" : "bg-[#DCFCE7] text-[#166534]"}`}
                >
                  {f.closedAt ? t("closed") : t("open")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
