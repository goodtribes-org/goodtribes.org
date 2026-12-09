"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import type { FormQuestion } from "@/lib/projectFormRules";
import { INVITES_PER_SEND } from "@/lib/interviewFormRules";
import { sendInterviewInvites, setInterviewFormOpen, shareInterviewForm } from "./interview-form-actions";
import DirectInterview from "./DirectInterview";

// The Målgruppsintervjuer step's ways to more interviews (#616): share the
// interview form's link (no login for whoever answers), invite by email, or
// type in a direct interview question by question. The answers land in one
// place with the log, and count for the step and the gate.
export default function InterviewSharing({
  slug,
  form,
  questions,
  counts,
  canManage,
  canInterview,
}: {
  slug: string;
  form: { id: string; url: string; open: boolean } | null;
  // The form's questions, or the guide's while there is no form yet.
  questions: FormQuestion[];
  counts: { LINK: number; EMAIL: number; DIRECT: number };
  canManage: boolean;
  canInterview: boolean;
}) {
  const t = useTranslations("InterviewSharing");
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [emails, setEmails] = useState("");
  const [note, setNote] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [interviewing, setInterviewing] = useState(false);
  const [pending, start] = useTransition();

  const err = (key: string) => setError(t.has(`error_${key}`) ? t(`error_${key}` as "error_generic") : t("error_generic"));

  function share() {
    setError(null);
    start(async () => {
      const res = await shareInterviewForm(slug);
      if ("error" in res) return err(res.error);
      router.refresh();
    });
  }
  function toggle(open: boolean) {
    start(async () => {
      const res = await setInterviewFormOpen(slug, open);
      if ("error" in res) return err(res.error);
      router.refresh();
    });
  }
  function invite() {
    setError(null);
    setMessage(null);
    start(async () => {
      const res = await sendInterviewInvites(slug, emails, note);
      if ("error" in res) return err(res.error);
      setMessage(
        [
          t("invitesSent", { count: res.sent }),
          res.skipped ? t("invitesSkipped", { count: res.skipped }) : "",
          res.invalid.length ? t("invitesInvalid", { list: res.invalid.join(", ") }) : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
      setEmails("");
    });
  }

  const total = counts.LINK + counts.EMAIL + counts.DIRECT;
  const box = "mt-5 rounded-2xl border border-dark-slate/10 bg-white p-5";
  const ghost = "rounded-full border border-dark-slate/15 px-3 py-1 text-sm font-medium text-dark-slate/70 hover:border-seagrass hover:text-dark-slate disabled:opacity-50";

  if (questions.length === 0 && !form) {
    // Nothing to ask yet: the guide (or the template below) comes first.
    return canManage ? <p className="mt-5 text-sm text-dark-slate/55">{t("needsGuide")}</p> : null;
  }

  return (
    <section className={box} aria-labelledby="interview-sharing">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dark-slate/45">{t("eyebrow")}</p>
      <h3 id="interview-sharing" className="text-lg font-semibold text-dark-slate">{t("heading")}</h3>
      <p className="mt-1 text-sm text-dark-slate/65">{t("intro")}</p>

      {form ? (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded-lg bg-dark-slate/5 px-3 py-1.5 text-sm text-dark-slate">{form.url}</code>
            {form.open && (
              <>
                <button
                  type="button"
                  className={ghost}
                  onClick={() => {
                    void navigator.clipboard?.writeText(form.url);
                    setCopied(true);
                  }}
                >
                  {copied ? t("copied") : t("copy")}
                </button>
                <a className={ghost} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(form.url)}`} target="_blank" rel="noopener noreferrer">
                  {t("facebook")}
                </a>
                {canManage && (
                  <button type="button" className={ghost} onClick={() => setInviteOpen((v) => !v)}>
                    {t("inviteToggle")}
                  </button>
                )}
              </>
            )}
          </div>
          <p className="mt-2 text-sm text-dark-slate/60">
            {form.open ? t("open") : t("closed")}
            {canManage && (
              <>
                {" "}
                <button type="button" disabled={pending} onClick={() => toggle(!form.open)} className="font-medium text-seagrass hover:underline">
                  {form.open ? t("close") : t("reopen")}
                </button>
                {" · "}
                <Link href={`/projects/${slug}/formular/${form.id}?tab=edit`} className="font-medium text-seagrass hover:underline">
                  {t("editQuestions")}
                </Link>
              </>
            )}
          </p>
          {inviteOpen && form.open && canManage && (
            <div className="mt-4 rounded-xl bg-dry-sage/10 p-4">
              <label className="block text-sm font-semibold text-dark-slate" htmlFor="interview-invite-emails">
                {t("inviteLabel")}
              </label>
              <p className="text-xs text-dark-slate/55">{t("inviteHelp", { max: INVITES_PER_SEND })}</p>
              <textarea
                id="interview-invite-emails"
                rows={3}
                value={emails}
                onChange={(e) => setEmails(e.target.value)}
                placeholder={"anna@example.com\nbengt@example.com"}
                className="mt-2 w-full rounded-lg border border-dark-slate/15 bg-white p-2 text-sm"
              />
              <textarea
                rows={2}
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("notePlaceholder")}
                className="mt-2 w-full rounded-lg border border-dark-slate/15 bg-white p-2 text-sm"
              />
              <button type="button" disabled={pending || !emails.trim()} onClick={invite} className="mt-2 rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">
                {pending ? t("sending") : t("send")}
              </button>
            </div>
          )}
        </>
      ) : (
        canManage && (
          <button type="button" disabled={pending} onClick={share} className="mt-4 rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">
            {t("createLink")}
          </button>
        )
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-dark-slate/10 pt-4">
        {canInterview && !interviewing && (
          <button type="button" className={ghost} onClick={() => setInterviewing(true)}>
            {t("direct")}
          </button>
        )}
        <span className="text-sm text-dark-slate/60">
          {total > 0 ? t("counts", { link: counts.LINK, email: counts.EMAIL, direct: counts.DIRECT }) : t("noAnswers")}
        </span>
        {total > 0 && (
          <Link href={`/projects/${slug}/interviews#svar`} className="text-sm font-medium text-seagrass hover:underline">
            {t("readAnswers")}
          </Link>
        )}
      </div>
      {interviewing && (
        <DirectInterview
          slug={slug}
          questions={questions}
          onDone={() => {
            setInterviewing(false);
            setMessage(t("directSaved"));
            router.refresh();
          }}
          onCancel={() => setInterviewing(false)}
        />
      )}
      {message && <p className="mt-3 text-sm text-seagrass">{message}</p>}
      {error && <p className="mt-3 text-sm text-[#92400E]">{error}</p>}
    </section>
  );
}
