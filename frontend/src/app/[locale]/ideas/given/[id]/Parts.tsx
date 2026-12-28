"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import DraftLimitNotice from "@/components/DraftLimitNotice";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { Link, useRouter } from "@/i18n/navigation";
import type { OwnDraft } from "@/lib/draftLimit";
import { MAX_THOUGHT, givenDreamHref } from "@/lib/givenDreamRules";
import { removeThought, startProject, writeThought } from "./actions";

const GREEN = "inline-flex min-h-12 items-center justify-center rounded-full bg-[#115C43] px-7 text-base font-semibold text-white hover:bg-[#0c4733] disabled:opacity-50";
const QUIET = "inline-flex min-h-11 items-center text-base font-semibold text-[#115C43] underline underline-offset-4";

const useLoginHref = (dreamId: string, at: string) => `/login?callbackUrl=${encodeURIComponent(`/${useLocale()}${givenDreamHref(dreamId)}${at}`)}`;

export function ThoughtForm({ dreamId, loggedIn }: { dreamId: string; loggedIn: boolean }) {
  const t = useTranslations("GivenDream");
  const login = useLoginHref(dreamId, "#tankar");
  const router = useRouter();
  const [text, setText] = useState("");
  const [note, setNote] = useState<"sent" | "gone" | "wait" | "error" | null>(null);
  const [busy, start] = useTransition();
  if (!loggedIn) return <p className="mt-7 border-t border-[#17302a]/12 pt-5 text-lg leading-8"><Link href={login} className="font-semibold text-[#115C43] underline underline-offset-4">{t("loginToWrite")}</Link></p>;
  return (
    <form
      className="mt-7"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setNote(null);
        start(async () => {
          const r = await writeThought(dreamId, text).catch(() => ({ error: "error" as const }));
          if ("ok" in r) { setText(""); setNote("sent"); }
          else if (r.error === "login") router.push(login);
          else setNote(r.error);
        });
      }}
    >
      <label htmlFor="tanke" className="text-lg font-bold">{t("yourThought")}</label>
      <textarea id="tanke" rows={3} maxLength={MAX_THOUGHT} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeholder")} aria-describedby="tanke-not" className="field-sizing-content mt-2 block min-h-28 w-full rounded-2xl border border-[#17302a]/40 p-4 text-lg leading-7 placeholder:text-[#5d6f69]" />
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="submit" disabled={!text.trim() || busy} className={GREEN}>{busy ? t("sending") : t("send")}</button>
        <p id="tanke-not" role="status" className={`text-base ${note && note !== "sent" ? "font-semibold text-[#8A2A0B]" : "text-[#33504a]"}`}>{note ? t(`note.${note}`) : t("withName")}</p>
      </div>
    </form>
  );
}

export function RemoveThought({ id }: { id: string }) {
  const t = useTranslations("GivenDream");
  const [sure, setSure] = useState(false);
  const [busy, start] = useTransition();
  if (!sure) return <button type="button" onClick={() => setSure(true)} className="min-h-11 text-sm font-semibold text-[#4d635c] underline underline-offset-4">{t("remove")}</button>;
  return (
    <p className="flex flex-wrap items-center gap-x-4 text-sm">
      <span>{t("removeSure")}</span>
      <button type="button" autoFocus disabled={busy} onClick={() => start(() => removeThought(id))} className="min-h-11 font-semibold text-[#8A2A0B] underline underline-offset-4">{t("removeYes")}</button>
      <button type="button" onClick={() => setSure(false)} className="min-h-11 font-semibold text-[#115C43] underline underline-offset-4">{t("removeNo")}</button>
    </p>
  );
}

// "Vill du driva drömmen?": no asking for leave, but a question back, since
// the one who says yes gets a project of their own.
export function StartBox({ dreamId, loggedIn, started }: { dreamId: string; loggedIn: boolean; started: boolean }) {
  const t = useTranslations("GivenDream");
  const router = useRouter();
  const login = useLoginHref(dreamId, "");
  const [asking, setAsking] = useState(false);
  const [drafts, setDrafts] = useState<OwnDraft[] | null>(null);
  const [error, setError] = useState<"gone" | "wait" | "error" | null>(null);
  const [busy, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (asking) heading.current?.focus(); }, [asking]);
  const display = newHomeDisplayFont.className;

  if (!asking) {
    return (
      <>
        <h2 className={`${display} text-2xl font-bold`}>{t(started ? "start.alsoTitle" : "start.title")}</h2>
        <p className="mt-2 text-base leading-7 text-[#33504a]">{t("start.body")}</p>
        <button type="button" className={started ? `${QUIET} mt-2` : `${GREEN} mt-4 w-full`} onClick={() => setAsking(true)}>{t(started ? "start.alsoButton" : "start.button")}</button>
      </>
    );
  }
  return (
    <div role="group" aria-labelledby="starta">
      <h2 id="starta" ref={heading} tabIndex={-1} className={`${display} text-2xl font-bold outline-none`}>{t("start.askTitle")}</h2>
      <p className="mt-2 text-base leading-7 text-[#33504a]">{t("start.askBody")}</p>
      {drafts && <div className="mt-4"><DraftLimitNotice drafts={drafts} /></div>}
      {error && <p role="alert" className="mt-3 text-base font-semibold text-[#8A2A0B]">{t(`note.${error}`)}</p>}
      {loggedIn ? (
        <button
          type="button"
          disabled={busy}
          className={`${GREEN} mt-4 w-full`}
          onClick={() => {
            setError(null);
            start(async () => {
              const r = await startProject(dreamId).catch(() => ({ error: "error" as const }));
              if ("slug" in r) router.push(`/projects/${r.slug}/borja?skapad=1`);
              else if ("draftLimit" in r) setDrafts(r.draftLimit);
              else if (r.error === "login") router.push(login);
              else setError(r.error);
            });
          }}
        >
          {busy ? t("start.starting") : t("start.go")}
        </button>
      ) : <Link href={login} className={`${GREEN} mt-4 w-full`}>{t("start.login")}</Link>}
      <button type="button" className={`${QUIET} mt-2`} onClick={() => setAsking(false)}>{t("start.notNow")}</button>
    </div>
  );
}
