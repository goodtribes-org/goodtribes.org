import { getTranslations } from "next-intl/server";
import { getProjectMenuCounts } from "@/lib/projectConversation";
import MenuRowNav, { type MenuEntry } from "./MenuRowNav";

// The project's menu row (#383): what you want to know on the left, the way
// into the work on the right. Everyone sees every entry — it's all open to
// read. Kommentarer and FAQ (#386) carry their counts. The chosen entry
// follows the address (MenuRowNav).
export default async function ProjectMenuRow({ slug, projectId }: { slug: string; projectId: string }) {
  const [t, counts] = await Promise.all([getTranslations("ProjectDetailPage"), getProjectMenuCounts(projectId)]);
  const base = `/projects/${slug}`;
  const entries: MenuEntry[] = [
    { key: "", label: t("menuProject"), href: base },
    { key: "stod", label: t("menuSupport"), href: `${base}/stod` },
    { key: "teamet", label: t("menuTeam"), href: `${base}/teamet` },
    { key: "kommentarer", label: t("menuComments"), href: `${base}/kommentarer`, count: counts.comments },
    { key: "uppdateringar", label: t("menuUpdates"), href: `${base}/uppdateringar` },
    { key: "faq", label: t("menuFaq"), href: `${base}/faq`, count: counts.faq },
    { key: "arbetsyta", label: t("menuWorkspace"), href: `${base}/arbetsyta`, divider: true },
  ];
  return <MenuRowNav slug={slug} entries={entries} label={t("menuProject")} />;
}
