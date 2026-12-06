"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { MAX_MEETING_TITLE } from "@/lib/meetingRules";
import { createMeeting } from "./actions";

export default function NewMeetingForm({ slug, today }: { slug: string; today: string }) {
  const t = useTranslations("ProjectMeetings");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [heldOn, setHeldOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await createMeeting(slug, { title, heldOn });
      if ("error" in res) setError(res.error);
      else router.push(`/projects/${slug}/moten/${res.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t("newPlaceholder")}
        aria-label={t("title")}
        maxLength={MAX_MEETING_TITLE}
        className="min-w-0 flex-1 rounded-full border border-[#E4E4DF] bg-white px-4 py-2 text-sm"
      />
      <input
        type="date"
        value={heldOn}
        onChange={(e) => setHeldOn(e.target.value)}
        aria-label={t("heldOn")}
        className="rounded-full border border-[#E4E4DF] bg-white px-4 py-2 text-sm"
      />
      <button type="submit" disabled={pending || !title.trim() || !heldOn} className="rounded-full bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-coral/90 disabled:opacity-60">
        {t("create")}
      </button>
      {error && <p className="m-0 w-full text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</p>}
    </form>
  );
}
