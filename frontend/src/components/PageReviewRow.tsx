"use client";

// Sidor som hålls aktuella (#487): one quiet line on a document — who is
// responsible, who last confirmed it's still true, and "✓ Stämmer". After
// six months it turns amber and asks whether it still holds.

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { PageReviewView } from "@/lib/pageReviews";
import { confirmPage, releasePage, takePage } from "@/app/[locale]/projects/[slug]/page-review-actions";

export default function PageReviewRow({
  slug,
  review,
  userId,
  isLead,
  className = "",
}: {
  slug: string;
  review: PageReviewView;
  userId: string;
  isLead: boolean;
  className?: string;
}) {
  const t = useTranslations("PageReview");
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();

  const run = (fn: (slug: string, target: string) => Promise<{ ok: true } | { error: string }>) => {
    setError(false);
    start(async () => {
      const res = await fn(slug, review.target);
      if ("error" in res) setError(true);
      router.refresh();
    });
  };

  const at = review.reviewedAt ? new Date(review.reviewedAt) : null;
  const dateFmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric" });
  const monthFmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "sv-SE", { month: "long", year: "numeric" });
  const who = review.reviewedBy?.name ?? t("someone");
  const mine = review.owner?.id === userId;
  const stale = review.status === "stale";

  const link = "inline-flex min-h-6 items-center font-semibold text-[#C2410C] hover:underline disabled:opacity-50";

  return (
    <div
      data-page-review={review.status}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-xs ${stale ? "border-[#F5D58A] bg-[#FEF6E0] text-[#7A4B00]" : "border-[#E4E4DF] bg-white text-dark-slate/65"} ${className}`}
    >
      <span>
        {review.status === "none"
          ? t("notConfirmed")
          : stale
            ? t("stale", { name: who, month: monthFmt.format(at!) })
            : t("confirmed", { name: who, date: dateFmt.format(at!) })}
        {review.changedSince && <span className="text-dark-slate/50"> · {t("changedSince")}</span>}
      </span>
      <button type="button" disabled={pending} onClick={() => run(confirmPage)} className={link}>
        ✓ {review.status === "none" ? t("confirm") : t("confirmAgain")}
      </button>
      <span className="ml-auto flex items-center gap-2">
        {review.owner ? (
          <>
            <span>{mine ? t("ownerYou") : t("owner", { name: review.owner.name ?? t("someone") })}</span>
            {(mine || isLead) && (
              <button type="button" disabled={pending} onClick={() => run(releasePage)} className="inline-flex min-h-6 items-center text-dark-slate/50 hover:text-dark-slate hover:underline disabled:opacity-50">
                {t("release")}
              </button>
            )}
          </>
        ) : (
          <>
            <span className="text-dark-slate/45">{t("noOwner")}</span>
            <button type="button" disabled={pending} onClick={() => run(takePage)} className={link}>
              {t("take")}
            </button>
          </>
        )}
      </span>
      {error && <span className="w-full text-[#92400E]">{t("failed")}</span>}
    </div>
  );
}
