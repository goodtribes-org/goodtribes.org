"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Lock, X } from "lucide-react";
import CardDialog from "@/components/CardDialog";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { publishProject } from "./publish-actions";
import { deleteProject } from "./leave-actions";

/** Who can open the draft besides you; null for someone who isn't in the team themselves. */
export type DraftSeenBy = { others: string[]; link: boolean } | null;

const LINK = "inline-flex min-h-11 items-center text-[15px] font-bold underline underline-offset-4 disabled:opacity-50";

// Shown on every page of a draft (#226), to its members only (the layout
// 404s everyone else). A quiet line (#1000): the project is private and may
// stay so, so publishing waits under Fler val and asks first. The owner can
// also throw the draft away, which frees a place under the three-draft limit.
export default function DraftBanner({
  slug,
  canPublish,
  canDelete,
  missing,
  seenBy,
}: {
  slug: string;
  canPublish: boolean;
  canDelete: boolean;
  missing: ("title" | "about")[];
  seenBy: DraftSeenBy;
}) {
  const t = useTranslations("ProjectDraft");
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  // The first questions (#984) say themselves that only you see it; there is nothing to publish yet.
  if (path === `/projects/${slug}/borja`) return null;

  function publish() {
    setError(null);
    start(async () => {
      const res = await publishProject(slug);
      if ("error" in res) setError(res.error === "missing" ? t("missingAbout") : t("publishFailed"));
      // The project page opens its share view (#273); a refresh alone would
      // just unmount this banner.
      else router.push(`/projects/${slug}?published=1`);
    });
  }

  function remove() {
    if (!confirm(t("confirmDelete"))) return;
    start(() => deleteProject(slug));
  }

  const others = seenBy?.others ?? [];
  const who = !seenBy ? t("bodyMember") : others.length === 0 ? t(seenBy.link ? "youAndLink" : "onlyYou") : others.length === 1 ? t("youAndOne", { name: others[0] || t("someone") }) : t("youAndMore", { count: others.length });

  return (
    <div className="relative -mt-8 mb-8 border-b border-[#D5E3EC] bg-white text-[#1D2B26]" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
      <div className="mx-auto flex max-w-[1044px] flex-wrap items-center gap-x-3 px-4 py-1.5 sm:px-8">
        <Lock aria-hidden className="h-4 w-4 shrink-0 text-navy" />
        <p className="m-0 min-w-0 flex-1 py-1.5 text-[15px] leading-snug"><strong>{t("notPublished")}</strong> {who}{seenBy?.link && others.length > 0 ? ` ${t("andLink")}` : ""}</p>
        {canPublish && (
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-bold text-navy">
            {t("more")}<ChevronDown aria-hidden className={`h-4 w-4 ${more ? "rotate-180" : ""}`} />
          </button>
        )}
        {canPublish && more && (
          <div className="flex basis-full flex-wrap gap-x-6 border-t border-[#E3E9E6]">
            <button type="button" disabled={pending} onClick={() => { setError(null); setAsking(true); }} className={`${LINK} text-navy`}>{t("publish")}</button>
            {canDelete && <button type="button" onClick={remove} disabled={pending} className={`${LINK} text-[#56605B]`}>{t("delete")}</button>}
          </div>
        )}
      </div>
      {asking && (
        <CardDialog label={t("publishAsk")} panel={false} onClose={() => setAsking(false)}>
          <div className="overflow-y-auto p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <h2 className="m-0 min-w-0 flex-1 text-[24px] font-bold leading-tight">{t("publishAsk")}</h2>
              <button type="button" onClick={() => setAsking(false)} aria-label={t("stayPrivate")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#EEF2EF] hover:bg-[#E2E8E4]"><X aria-hidden className="h-5 w-5" /></button>
            </div>
            <p className="mb-0 mt-3 text-[16px] leading-relaxed">{t("publishMeans")}</p>
            {missing.length > 0 && (
              <p className="mb-0 mt-3 text-[16px]">{t("missingAbout")} <Link href={`/projects/${slug}/edit`} className="font-bold text-navy underline">{t("editLink")}</Link></p>
            )}
            {error && <p role="alert" className="mb-0 mt-3 text-[15px] font-semibold text-[#A12B1B]">{error}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" data-autofocus onClick={() => setAsking(false)} className="inline-flex min-h-12 items-center rounded-full bg-navy px-6 text-[16px] font-bold text-white hover:opacity-90">{t("stayPrivate")}</button>
              <button type="button" onClick={publish} disabled={pending || missing.length > 0} className="inline-flex min-h-12 items-center rounded-full border-2 border-navy px-5 text-[16px] font-bold text-navy hover:bg-[#EEF3F6] disabled:opacity-50">{pending ? t("publishing") : t("publishYes")}</button>
            </div>
          </div>
        </CardDialog>
      )}
    </div>
  );
}
