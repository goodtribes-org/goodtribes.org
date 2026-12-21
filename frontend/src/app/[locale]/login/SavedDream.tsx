"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { peekGuideHandoff } from "@/lib/guideHandoff";

// The dream the visitor gave in Drömguiden, read back from the guide's
// copy for this tab (lib/guideHandoff, saved before it sends them here).
// Shows them it's kept, so logging in feels like the next step of what they
// started, not a wall.
export default function SavedDream() {
  const t = useTranslations("Auth");
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    try {
      const dream = (peekGuideHandoff()?.answers as { dream?: unknown } | undefined)?.dream;
      if (typeof dream === "string" && dream.trim()) setText(dream.trim());
    } catch {
      // no storage: just no quote
    }
  }, []);

  if (!text) return null;
  return (
    <figure className="mb-8 rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-seagrass">{t("dreamSaved")}</figcaption>
      <blockquote className="mt-1 text-sm italic text-dark-slate/80 line-clamp-4">”{text}”</blockquote>
    </figure>
  );
}
