"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { FounderVetoMode } from "@/lib/founderVetoRules";
import { requestToJoin } from "../join-actions";
import { H3, ORANGE, QUIET } from "../pageStyle";

export type SoughtSkill = { id: string; name: string; meta: string; note: string | null };

// What we look for, and Gå med: "Det kan jag" opens the same few lines to the
// team with the skill already written. Logged out, the way goes by the login
// page and back to the open form (?gamed=<skill or 1>).
export default function JoinBox({ projectId, slug, loggedIn, canJoin, pending, founderVeto, skills }: {
  projectId: string;
  slug: string;
  loggedIn: boolean;
  canJoin: boolean;
  /** Already asked, and the team hasn't answered. */
  pending: boolean;
  /** Grundarens veto (#917): said again where someone asks to join. */
  founderVeto: FounderVetoMode;
  skills: SoughtSkill[];
}) {
  const t = useTranslations("ProjectPage");
  const tVeto = useTranslations("FounderVeto");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(pending);
  const [error, setError] = useState(false);
  const [sending, start] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);
  const done = useRef<HTMLParagraphElement>(null);

  function begin(skill?: SoughtSkill) {
    if (skill) setText((now) => now || t("iCanMessage", { skill: skill.name }));
    setOpen(true);
    requestAnimationFrame(() => field.current?.focus());
  }
  const login = (what: string) => `/login?callbackUrl=${encodeURIComponent(`/projects/${slug}?gamed=${what}#hjalp`)}`;

  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !loggedIn) return;
    resumed.current = true;
    const url = new URL(window.location.href);
    const what = url.searchParams.get("gamed");
    if (!what) return;
    url.searchParams.delete("gamed");
    // null, so Next picks the new address up and a later action keeps it.
    window.history.replaceState(null, "", url);
    if (canJoin && !sent) begin(skills.find((s) => s.id === what));
    // Once, back from the login page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function send() {
    setError(false);
    start(async () => {
      try {
        await requestToJoin(projectId, slug, text.trim());
        setSent(true);
        requestAnimationFrame(() => done.current?.focus());
      } catch {
        setError(true);
      }
    });
  }
  const asks = canJoin && !sent;
  const button = (label: string, className: string, skill?: SoughtSkill) =>
    loggedIn ? <button key={label} type="button" onClick={() => begin(skill)} className={className}>{label}</button> : <Link key={label} href={login(skill?.id ?? "1")} className={className}>{label}</Link>;

  return (
    <>
      {skills.length > 0 && (
        <div className="mt-6">
          <h3 className={H3}>{t("skillsHeading")}</h3>
          <ul className="m-0 mt-3 grid list-none gap-4 p-0 sm:grid-cols-2">
            {skills.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-white p-5">
                <div className="min-w-0">
                  <p className={`${H3} [overflow-wrap:anywhere]`}>{s.name}</p>
                  {s.meta && <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{s.meta}</p>}
                  {s.note && <p className="m-0 mt-1 text-[16px] leading-snug text-dark-slate">{s.note}</p>}
                </div>
                {asks && button(t("iCan"), QUIET, s)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {asks && !open && <div className="mt-6">{button(t("joinTeam"), ORANGE)}</div>}
      {asks && open && (
        <div className="mt-6 rounded-[18px] bg-white p-5">
          <h3 className={H3}>{t("joinTeam")}</h3>
          <p className="m-0 mt-1 text-[16px] leading-snug text-dark-slate">{t("joinIntro")}</p>
          <label htmlFor="gamed-text" className="mb-1.5 mt-4 block text-[16px] font-semibold text-dark-slate">{t("joinLabel")}</label>
          <textarea id="gamed-text" ref={field} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className="w-full rounded-2xl border-2 border-[#8A9791] p-3.5 text-[17px] text-dark-slate focus:border-[#12486C] focus:outline-none" />
          <p className="m-0 mt-2 text-[15px] text-dark-slate/80" data-founder-veto={founderVeto}>{tVeto(`badge.${founderVeto}`)}</p>
          {error && <p role="alert" className="m-0 mt-2 text-[16px] font-semibold text-[#A32A14]">{t("joinError")}</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={send} disabled={sending} className={ORANGE}>{t(sending ? "joinSending" : "joinSend")}</button>
            <button type="button" onClick={() => setOpen(false)} className={`${QUIET} !min-h-12`}>{t("joinCancel")}</button>
          </div>
        </div>
      )}
      {canJoin && sent && <p ref={done} tabIndex={-1} role="status" className="m-0 mt-6 rounded-[18px] bg-white p-5 text-[17px] font-semibold text-dark-slate outline-none">{t("joinSent")}</p>}
    </>
  );
}
