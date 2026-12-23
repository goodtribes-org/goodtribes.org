export const dynamic = "force-dynamic";

import { hasLocale, type Locale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import HomeScene from "@/components/ny-startsida/HomeScene";
import ValueSections from "@/components/ny-startsida/ValueSections";
import { getStartPageData } from "@/components/ny-startsida/startPageData";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  if (!hasLocale(routing.locales, rawLocale)) notFound();
  const locale: Locale = rawLocale;
  const data = await getStartPageData(locale);

  return (
    // Full-bleed, out of the site layout's content column. 100vw includes the
    // scrollbar, so the few extra pixels are clipped instead of scrolling.
    <div className="-mb-12 -mt-8 bg-[#FCFCFB] text-[#1B1F1D]" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
      <style>{`html, body { overflow-x: clip; }`}</style>
      <HomeScene locale={locale} tasks={data.tasks.length === 0 ? "none" : data.tasks[0].time === "MIN15" ? "quarter" : "any"} />
      <ValueSections locale={locale} data={data} />
    </div>
  );
}
