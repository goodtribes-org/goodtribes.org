import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import RemoveOwnAnswer from "./RemoveOwnAnswer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

// The person's own "remove my answer" link from an interview form's thanks
// (#616). The token in ?k= is the only key; nothing is shown before they
// confirm, so the link reveals nothing to whoever else gets hold of it.
export default async function RemoveAnswerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; formSlug: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { locale, formSlug } = await params;
  const { k } = await searchParams;
  const t = await getTranslations({ locale, namespace: "PublicForm" });
  return (
    <div className="mx-auto max-w-xl py-10">
      <h1 className="text-2xl font-bold text-dark-slate">{t("removeHeading")}</h1>
      <p className="mt-2 text-dark-slate/70">{t("removeBody")}</p>
      <div className="mt-6">
        <RemoveOwnAnswer formSlug={formSlug} token={k ?? ""} />
      </div>
    </div>
  );
}
