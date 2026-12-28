export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import ProjectSky from "@/app/[locale]/projects/[slug]/ProjectSky";
import { auth } from "@/auth";
import MoneyPage from "@/components/ekonomi/MoneyPage";
import { buildMetadata } from "@/lib/metadata";
import { loadMoney } from "@/lib/money";

// The foundation's own money, open to everyone (Niklas 2026-12-25).
type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Money" });
  return buildMetadata({ locale, path: "/ekonomi", title: t("foundation.tab"), description: t("foundation.intro") });
}

export default async function FoundationMoneyPage({ params }: Props) {
  const [{ locale }, session, t] = await Promise.all([params, auth(), getTranslations("Money")]);
  return (
    <>
      <ProjectSky picture={null} />
      <div data-project-inner><MoneyPage data={await loadMoney(null, session?.user?.id ?? null, t("someone"))} lang={locale} /></div>
    </>
  );
}
