import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LEAD, TITLE } from "@/components/resan/styles";

/** A page under Omröstningar (#1073): the way back, a heading and the content on one surface. */
export default async function PollFrame({ slug, title, form = false, children }: { slug: string; title?: string; form?: boolean; children: ReactNode }) {
  const t = await getTranslations("OnePlace.decisions");
  return (
    <div data-poll-form={form ? "" : undefined} className="px-1 pt-3 sm:px-2 sm:pt-5">
      <Link href={`/projects/${slug}/polls`} className="inline-flex min-h-11 items-center gap-2 text-[16px] font-semibold text-[var(--c)] underline-offset-4 hover:underline"><ArrowLeft aria-hidden className="h-5 w-5" />{t("allPolls")}</Link>
      {title && <h1 className={`${TITLE} m-0 mt-2`}>{title}</h1>}
      {form && <p className={`${LEAD} m-0`}>{t("newLead")}</p>}
      <div className={form ? "mt-6 max-w-[640px]" : ""}>{children}</div>
    </div>
  );
}
