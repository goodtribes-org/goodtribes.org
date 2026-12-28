export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import ProjectSky from "@/app/[locale]/projects/[slug]/ProjectSky";
import { openJourney } from "@/lib/testJourneys";
import Welcome from "./Welcome";

// The test journey's first and last page (Niklas 2026-12-28). Opening it
// writes nothing: a chat app fetches the link to show a preview.
type Props = { params: Promise<{ locale: Locale; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "TestJourney" });
  return { title: t("title"), description: t("description"), robots: { index: false, follow: false }, referrer: "no-referrer", openGraph: { title: t("title"), description: t("description") } };
}

export default async function TestJourneyPage({ params }: Props) {
  const { locale, token } = await params;
  const j = await openJourney(token);
  const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });
  return (
    <>
      <ProjectSky picture={null} />
      <div data-project-inner className="mx-auto w-full max-w-[640px] px-3 pb-14 sm:px-0 text-[#1B2F2A]">
        <Welcome token={token} journey={j && !j.late ? { state: j.state, host: j.hostName, until: day(j.openUntil), gone: day(j.deleteAt) } : null} />
      </div>
    </>
  );
}
