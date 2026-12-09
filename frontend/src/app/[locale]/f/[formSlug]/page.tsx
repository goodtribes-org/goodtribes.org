import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { parseQuestions, publicQuestions } from "@/lib/projectForms";
import PublicForm from "./PublicForm";

export const dynamic = "force-dynamic";

// Formulär (#477): the public side. No login. The project is named only when
// it's published (a draft's name is still private); a hidden project's forms
// are gone.
async function loadForm(formSlug: string) {
  const form = await prisma.projectForm.findUnique({
    where: { slug: formSlug },
    select: { slug: true, title: true, intro: true, questions: true, askContact: true, isInterview: true, closedAt: true, project: { select: { title: true, publishedAt: true, hiddenAt: true } } },
  });
  return form && !form.project.hiddenAt ? form : null;
}

export async function generateMetadata({ params }: { params: Promise<{ formSlug: string }> }): Promise<Metadata> {
  const { formSlug } = await params;
  const form = await loadForm(formSlug);
  return { title: form?.title ?? "GoodTribes", robots: { index: false, follow: false } };
}

export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; formSlug: string }>;
  searchParams: Promise<{ via?: string }>;
}) {
  const { locale, formSlug } = await params;
  const { via } = await searchParams;
  const form = await loadForm(formSlug);
  if (!form) notFound();
  const t = await getTranslations({ locale, namespace: "PublicForm" });

  return (
    <div className="mx-auto max-w-2xl py-6">
      {form.project.publishedAt && <p className="m-0 text-sm font-semibold uppercase tracking-widest text-dark-slate/45">{t("from", { project: form.project.title })}</p>}
      <h1 className="mt-1 text-3xl font-bold text-dark-slate">{form.title}</h1>
      {form.intro && <p className="mt-3 whitespace-pre-line text-dark-slate/75">{form.intro}</p>}
      <div className="mt-8">
        {form.closedAt ? (
          <p className="rounded-2xl border border-[#E4E4DF] bg-white p-6 text-dark-slate/70">{t("closed")}</p>
        ) : (
          <PublicForm
            formSlug={form.slug}
            // An interview question's `tests` stays on the server (#616).
            questions={publicQuestions(parseQuestions(form.questions))}
            askContact={form.askContact}
            isInterview={form.isInterview}
            via={via ?? null}
          />
        )}
      </div>
    </div>
  );
}
