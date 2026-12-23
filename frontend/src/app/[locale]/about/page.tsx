import type { Metadata } from "next";
import { auth } from "@/auth";
import { isSiteAdmin } from "@/lib/authz";
import { getSitePage } from "@/lib/sitePages";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { htmlToPreviewText } from "@/lib/renderBody";
import { DEFAULT_SITE_PAGES } from "@/lib/defaultSitePages";
import EditableSitePage from "@/components/EditableSitePage";
import Pillars from "@/components/Pillars";
import { getAboutPillars } from "@/lib/aboutPillars";
import { getTranslations } from "next-intl/server";
import { buildMetadata } from "@/lib/metadata";
import type { Locale } from "next-intl";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const page = (await getSitePage("about", locale)) ?? DEFAULT_SITE_PAGES.about[locale];
  return buildMetadata({
    locale,
    path: "/about",
    title: page.title,
    description: htmlToPreviewText(page.body).slice(0, 160),
  });
}

export default async function AboutPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const session = await auth();
  const canEdit = session?.user?.id ? await isSiteAdmin(session.user.id) : false;

  const [sitePage, pillars, t] = await Promise.all([
    getSitePage("about", locale),
    getAboutPillars(locale),
    getTranslations({ locale, namespace: "AboutPillars" }),
  ]);
  const page = sitePage ?? DEFAULT_SITE_PAGES.about[locale];

  return (
    <EditableSitePage
      slug="about"
      locale={locale}
      canEdit={canEdit}
      title={page.title}
      body={sanitizeHtml(page.body)}
      titleClassName="text-4xl"
      className="max-w-5xl"
      articleClassName="max-w-3xl mx-auto"
      belowTitle={
        <Pillars
          headings={pillars.headings}
          bodies={pillars.bodies}
          canEdit={canEdit}
          editHref="/site-admin/about-pillars"
          editLabel={t("editLink")}
        />
      }
    />
  );
}
