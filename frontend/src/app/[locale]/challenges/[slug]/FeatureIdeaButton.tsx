"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { setAnswerFeatured } from "../actions";

export default function FeatureIdeaButton({ slug, projectId, featured }: { slug: string; projectId: string; featured: boolean }) {
  const t = useTranslations("Challenges");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => { await setAnswerFeatured(slug, projectId, !featured); router.refresh(); })}
      className="self-start text-xs font-medium text-seagrass hover:underline disabled:opacity-50"
    >
      {featured ? t("unfeature") : t("feature")}
    </button>
  );
}
