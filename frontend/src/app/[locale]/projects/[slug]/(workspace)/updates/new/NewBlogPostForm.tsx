"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { createBlogPost, draftUpdate, snoozeUpdateReminder } from "./actions";
import { PROJECT_UPDATE_STATUSES } from "@/lib/projectUpdates";
import { UPDATE_STATUS_STYLE } from "@/components/ProjectUpdateStatusBadge";
import type { ProjectUpdateStatus } from "@prisma/client";

// A project update (#469): pick how it's going, write a few lines (or let the
// coach make a draft from what happened), publish. Without a status it's an
// ordinary news post with a title, as before.
export default function NewBlogPostForm({
  slug, projectTitle, aiAvailable, skills, canSnooze,
}: {
  slug: string; projectTitle: string; aiAvailable: boolean; skills: string[]; canSnooze: boolean;
}) {
  const t = useTranslations("NewBlogPostForm");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [drafting, startDraft] = useTransition();
  const [status, setStatus] = useState<ProjectUpdateStatus | null>("ON_TRACK");
  const [body, setBody] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [snoozed, setSnoozed] = useState(false);

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await createBlogPost(slug, formData);
    });
  }

  function makeDraft() {
    setNote(null);
    startDraft(async () => {
      const res = await draftUpdate(slug, status);
      if ("text" in res) setBody(res.text);
      else setNote(res.error === "nothing" ? t("draftNothing") : res.error === "failed" ? t("draftFailed") : res.error);
    });
  }

  function snooze() {
    startTransition(async () => {
      const res = await snoozeUpdateReminder(slug);
      if ("ok" in res) { setSnoozed(true); router.refresh(); }
    });
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-dark-slate">{t("statusLabel", { project: projectTitle })}</legend>
        <input type="hidden" name="status" value={status ?? ""} />
        <div className="flex flex-wrap gap-2">
          {PROJECT_UPDATE_STATUSES.map((s) => {
            const st = UPDATE_STATUS_STYLE[s];
            const on = status === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setStatus(s)}
                className="rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors"
                style={{ background: on ? st.bg : "white", color: st.fg, borderColor: on ? st.fg : "#E4E4DF" }}
              >
                {t(`status_${s}`)}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={status === null}
            onClick={() => setStatus(null)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${status === null ? "border-dark-slate/40 bg-dry-sage/40 text-dark-slate" : "border-[#E4E4DF] bg-white text-dark-slate/60"}`}
          >
            {t("statusNone")}
          </button>
        </div>
        {status === "NEEDS_HELP" && (
          <p className="mt-2 text-sm text-[#92400E]">
            {skills.length > 0
              ? t("needsHelpSkills", { skills: skills.join(", ") })
              : t.rich("needsHelpNoSkills", { link: (c) => <Link href={`/projects/${slug}/edit`} className="font-semibold underline">{c}</Link> })}
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="title" className="block text-sm font-medium text-dark-slate mb-1">
          {t("titleLabel")} {status ? <span className="font-normal text-dark-slate/50">{t("optional")}</span> : <span className="text-watermelon">*</span>}
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required={!status}
          maxLength={200}
          placeholder={t("titlePlaceholder")}
          className="w-full border border-muted-teal rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coral focus:border-transparent"
        />
      </div>
      <div>
        <div className="mb-1 flex items-center gap-3">
          <label htmlFor="body" className="block text-sm font-medium text-dark-slate">
            {t("contentLabel")} <span className="text-watermelon">*</span>
          </label>
          {aiAvailable && (
            <button type="button" onClick={makeDraft} disabled={drafting} className="ml-auto rounded-full border border-[#E4E4DF] bg-white px-3 py-1 text-xs font-semibold text-dark-slate hover:bg-dry-sage/40 disabled:opacity-60">
              {drafting ? t("drafting") : t("draftButton")}
            </button>
          )}
        </div>
        <textarea
          id="body"
          name="body"
          required
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={status ? t("contentPlaceholderUpdate") : t("contentPlaceholder")}
          className="w-full border border-muted-teal rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coral focus:border-transparent resize-y"
        />
        {note && <p className="mt-1 text-sm text-dark-slate/60">{note}</p>}
        {aiAvailable && !note && <p className="mt-1 text-xs text-dark-slate/45">{t("draftHint")}</p>}
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="w-full bg-coral text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-watermelon transition-colors disabled:opacity-60"
      >
        {isPending ? t("publishing") : t("publishButton")}
      </button>
      {canSnooze && (
        snoozed
          ? <p className="text-center text-sm text-dark-slate/55">{t("snoozed")}</p>
          : <button type="button" onClick={snooze} className="text-sm text-dark-slate/55 underline-offset-2 hover:underline">{t("snooze")}</button>
      )}
    </form>
  );
}
