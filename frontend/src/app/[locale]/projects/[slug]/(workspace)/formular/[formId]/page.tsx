import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Link } from "@/i18n/navigation";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { hasProjectRole, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { eraseOldContactData, parseQuestions, type FormAnswers } from "@/lib/projectForms";
import { DISPLAY } from "@/components/resan/styles";
import { isOnePlace } from "@/lib/featureFlags";
import FormToolbar from "./FormToolbar";
import FormEditor from "./FormEditor";
import ResponseList, { type ResponseRow } from "./ResponseList";

export const dynamic = "force-dynamic";

// One form: its answers (default once there are any) and its editor.
export default async function FormPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string; formId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale, slug, formId } = await params;
  const { tab } = await searchParams;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) notFound();
  const form = await prisma.projectForm.findUnique({
    where: { id: formId },
    select: { id: true, slug: true, title: true, intro: true, questions: true, askContact: true, isInterview: true, closedAt: true, project: { select: { id: true, slug: true } } },
  });
  if (!form || form.project.slug !== slug) notFound();
  if (!((await hasProjectRole(form.project.id, userId, PROJECT_LEAD_ROLES)) || (await isSiteAdmin(userId)))) notFound();

  // The 12-month rule, applied before anyone looks at the answers.
  await eraseOldContactData().catch(() => 0);
  const [responses, t] = await Promise.all([
    prisma.projectFormResponse.findMany({
      where: { formId: form.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, answers: true, name: true, email: true, handledAt: true, personalDataErasedAt: true, createdAt: true },
    }),
    getTranslations({ locale, namespace: "ProjectForms" }),
  ]);
  const questions = parseQuestions(form.questions);
  const showEdit = tab === "edit" || (tab !== "answers" && responses.length === 0);

  // How many picked each option. Shown as counted, never weighted or summed
  // into anything else.
  const summary = questions
    .filter((q) => q.type === "choice" || q.type === "multi")
    .map((q) => ({
      id: q.id,
      label: q.label,
      options: (q.options ?? []).map((o) => ({
        label: o,
        count: responses.filter((r) => {
          const v = (r.answers as FormAnswers)[q.id];
          return Array.isArray(v) ? v.includes(o) : v === o;
        }).length,
      })),
    }));

  const rows: ResponseRow[] = responses.map((r) => ({
    id: r.id,
    at: r.createdAt.toISOString(),
    name: r.name,
    email: r.email,
    handled: r.handledAt !== null,
    erased: r.personalDataErasedAt !== null,
    answers: questions.map((q) => {
      const v = (r.answers as FormAnswers)[q.id];
      return { label: q.label, value: Array.isArray(v) ? v.join(", ") : (v ?? null) };
    }),
  }));

  const one = await isOnePlace(userId);
  const base = `/projects/${slug}/formular/${form.id}`;
  const tabClass = (active: boolean) =>
    `-mb-px border-b-2 px-3 py-2 text-sm ${active ? "border-coral font-semibold text-dark-slate" : "border-transparent text-dark-slate/60 hover:text-dark-slate"}`;

  return (
    <div data-plain={one ? "" : undefined} data-settings={one ? "" : undefined} data-form-room={one ? "" : undefined} className="max-w-3xl">
      <Link href={`/projects/${slug}/formular`} className="text-sm text-dark-slate/60 hover:text-dark-slate">
        ← {t("back")}
      </Link>
      <h1 className={one ? `mt-1 ${DISPLAY}` : "mt-2 text-2xl font-bold text-dark-slate"}>{form.title}</h1>
      <FormToolbar formId={form.id} formSlug={form.slug} closed={form.closedAt !== null} projectSlug={slug} />

      <div className="mt-6 flex gap-1 border-b border-muted-teal/30">
        <Link href={`${base}?tab=answers`} className={tabClass(!showEdit)}>
          {t("tabAnswers", { count: responses.length })}
        </Link>
        <Link href={`${base}?tab=edit`} className={tabClass(showEdit)}>
          {t("tabEdit")}
        </Link>
      </div>

      <div className="mt-6">
        {showEdit ? (
          <FormEditor
            formId={form.id}
            initial={{ title: form.title, intro: form.intro ?? "", askContact: form.askContact, questions, isInterview: form.isInterview }}
          />
        ) : responses.length === 0 ? (
          <p className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-sm text-dark-slate/60">{t("noAnswers")}</p>
        ) : (
          <>
            {summary.length > 0 && (
              <section className="mb-8">
                <h2 className="mb-3 text-lg font-semibold text-dark-slate">{t("summary")}</h2>
                <div className="flex flex-col gap-4">
                  {summary.map((q) => {
                    const max = Math.max(1, ...q.options.map((o) => o.count));
                    return (
                      <div key={q.id} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
                        <p className="m-0 mb-2 font-semibold text-dark-slate">{q.label}</p>
                        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                          {q.options.map((o) => (
                            <li key={o.label} className="text-sm">
                              <div className="flex justify-between gap-2 text-dark-slate/80">
                                <span>{o.label}</span>
                                <span className="tabular-nums text-dark-slate/60">{t("choiceCount", { count: o.count })}</span>
                              </div>
                              <div className="mt-0.5 h-1.5 rounded-full bg-dry-sage/40">
                                <div className="h-1.5 rounded-full bg-muted-teal" style={{ width: `${(o.count / max) * 100}%` }} />
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            <h2 className="mb-3 text-lg font-semibold text-dark-slate">{t("answers")}</h2>
            <ResponseList rows={rows} locale={locale} />
          </>
        )}
      </div>
    </div>
  );
}
