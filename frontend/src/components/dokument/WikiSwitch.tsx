"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";

/** To another wiki page, from the page itself (#1073): the list of them stands beside only where there is room. */
export default function WikiSwitch({ slug, current, pages }: { slug: string; current: string; pages: { slug: string; title: string }[] }) {
  const t = useTranslations("OnePlace.docs");
  const router = useRouter();
  if (pages.length < 2) return null;
  return (
    <label className="flex min-w-0 max-w-full items-center gap-2 text-[16px] text-dark-slate/85">
      {t("wikiSwitch")}
      <select value={current} onChange={(e) => router.push(`/projects/${slug}/wiki/${e.target.value}`)} className="min-h-11 min-w-0 flex-1 rounded-full border border-[#8B9891] bg-white px-4 text-[16px] text-dark-slate">
        {pages.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
      </select>
    </label>
  );
}
