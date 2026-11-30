import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getProjectMenuCounts } from "@/lib/projectConversation";
import MenuRowScroll from "./MenuRowScroll";

// The project's menu row (#383): what you want to know on the left, the way
// into the work on the right, the chosen one with an orange line right under
// its label. Everyone sees every entry — it's all open to read. Kommentarer
// and FAQ (#386) carry their counts.
export type ProjectMenuKey = "projektet" | "stod" | "teamet" | "kommentarer" | "uppdateringar" | "faq" | "arbetsyta";

export default async function ProjectMenuRow({ slug, projectId, active }: { slug: string; projectId: string; active: ProjectMenuKey }) {
  const [t, counts] = await Promise.all([getTranslations("ProjectDetailPage"), getProjectMenuCounts(projectId)]);
  const base = `/projects/${slug}`;
  const info: { key: ProjectMenuKey; label: string; href: string; count?: number }[] = [
    { key: "projektet", label: t("menuProject"), href: base },
    { key: "stod", label: t("menuSupport"), href: `${base}#stod` },
    { key: "teamet", label: t("menuTeam"), href: `${base}/members` },
    { key: "kommentarer", label: t("menuComments"), href: `${base}/kommentarer`, count: counts.comments },
    { key: "uppdateringar", label: t("menuUpdates"), href: `${base}/updates` },
    { key: "faq", label: t("menuFaq"), href: `${base}/faq`, count: counts.faq },
  ];
  const item = (key: ProjectMenuKey, label: string, href: string, count?: number) => {
    const on = key === active;
    return (
      <Link key={key} href={href} aria-current={on ? "page" : undefined} className={`shrink-0 px-3 pb-2 pt-4 text-[15px] font-semibold ${on ? "text-dark-slate" : "text-[#3E4541] hover:text-dark-slate"}`}>
        <span className="inline-block pb-1.5" style={{ boxShadow: on ? "inset 0 -3px 0 #E8531F" : "none" }}>
          {label}
          {!!count && <span className="ml-1 text-xs font-normal text-[#A3A8A5]">{count}</span>}
        </span>
      </Link>
    );
  };
  return (
    <nav className="sticky top-0 z-20 mt-8 bg-[#FCFCFB]/95 pb-2 backdrop-blur" aria-label={t("menuProject")}>
      <MenuRowScroll className="relative mx-auto flex max-w-[1160px] items-center gap-1 overflow-x-auto px-4 sm:px-8 lg:justify-center lg:gap-1.5">
        {info.map((i) => item(i.key, i.label, i.href, i.count))}
        <span className="mx-2 h-6 w-px shrink-0 bg-[#D5D2CA]" aria-hidden />
        {item("arbetsyta", t("menuWorkspace"), `${base}/arbetsyta`)}
      </MenuRowScroll>
    </nav>
  );
}
