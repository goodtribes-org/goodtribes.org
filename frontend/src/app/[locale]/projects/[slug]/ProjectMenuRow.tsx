import { getTranslations } from "next-intl/server";
import MenuRowNav from "./MenuRowNav";

// The team's way between the page visitors read and the work itself (#1064).
// Visitors have no row: everything they need is on the one page.
export default async function ProjectMenuRow({ slug }: { slug: string }) {
  const t = await getTranslations("ProjectPage");
  return (
    <MenuRowNav
      slug={slug}
      label={t("sideMenu")}
      entries={[
        { key: "", label: t("sidePage"), href: `/projects/${slug}` },
        { key: "arbetsyta", label: t("sideWork"), href: `/projects/${slug}/arbetsyta` },
      ]}
    />
  );
}
