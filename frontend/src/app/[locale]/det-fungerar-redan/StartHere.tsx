"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import DraftLimitNotice from "@/components/DraftLimitNotice";
import { PILL, PILL_DARK } from "@/components/listsida/styles";
import type { OwnDraft } from "@/lib/draftLimit";
import { MAX_PLACE, cleanPlace } from "@/lib/provenExamples";
import { startExample } from "./actions";

type Props = { id: string; title: string; tasks: { title: string; time: string }[]; stop: string; loggedIn: boolean; display: string };

// Where, then what the project begins with, then the project itself. The
// place waits in this browser while someone logs in, never in the address.
export default function StartHere({ id, title, tasks, stop, loggedIn, display }: Props) {
  const t = useTranslations("ProvenExamples");
  const locale = useLocale();
  const router = useRouter();
  const key = `gt:proven:${id}`;
  const [text, setText] = useState("");
  const [place, setPlace] = useState("");
  const [drafts, setDrafts] = useState<OwnDraft[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const kept = cleanPlace(localStorage.getItem(key));
      if (kept) { setText(kept); setPlace(kept); }
    } catch { /* no storage: the question is asked again */ }
  }, [key]);

  const login = () => {
    try { localStorage.setItem(key, place); } catch { /* asked again afterwards */ }
    router.push(`/login?callbackUrl=${encodeURIComponent(`/${locale}/det-fungerar-redan/${id}#starta`)}`);
  };
  const start = () => {
    if (!loggedIn) return login();
    setFailed(false);
    startTransition(async () => {
      try {
        const r = await startExample(id, place);
        if ("slug" in r) {
          try { localStorage.removeItem(key); } catch { /* nothing kept */ }
          router.push(`/projects/${r.slug}/arbetsyta`);
        } else if ("draftLimit" in r) setDrafts(r.draftLimit);
        else if (r.error === "login") login();
        else setFailed(true);
      } catch { setFailed(true); }
    });
  };

  return (
    <section id="starta" className="mt-12 scroll-mt-24 rounded-[24px] bg-[#DDF0CF] p-6 sm:p-10">
      {place ? (
        <>
          <h2 ref={heading} tabIndex={-1} className={`${display} break-words text-[30px] font-extrabold leading-tight outline-none sm:text-[38px]`}>{t("titleIn", { title, place })}</h2>
          <p className="mt-2 text-lg">{t("startBody")}</p>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2">
            {tasks.map((x, i) => (
              <li key={x.title} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4 text-lg font-semibold">
                <span className="flex min-w-0 items-center gap-3"><span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-seagrass text-base text-white">{i + 1}</span>{x.title}</span>
                <span className="shrink-0 text-base font-normal text-[#4A514D]">{x.time}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-lg"><strong>{t("stop")}</strong> {stop}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={start} disabled={busy} className={`${PILL} ${PILL_DARK} disabled:opacity-60`}>{busy ? t("starting") : loggedIn ? t("start") : t("loginAndStart")}</button>
            <button type="button" disabled={busy} onClick={() => { setPlace(""); setDrafts(null); setFailed(false); try { localStorage.removeItem(key); } catch { /* nothing kept */ } requestAnimationFrame(() => input.current?.focus()); }} className="min-h-11 text-base font-semibold underline underline-offset-4">{t("changePlace")}</button>
          </div>
          {!loggedIn && <p className="mt-3 text-base text-[#4A514D]">{t("loginNote")}</p>}
          {failed && <p role="alert" className="mt-3 text-base font-semibold text-watermelon">{t("failed")}</p>}
          {drafts && <div className="mt-5"><DraftLimitNotice drafts={drafts} newTab /></div>}
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); const p = cleanPlace(text); if (p) { setPlace(p); requestAnimationFrame(() => heading.current?.focus()); } }}>
          <label htmlFor="proven-place" className={`${display} block text-[30px] font-extrabold leading-tight sm:text-[38px]`}>{t("where")}</label>
          <p className="mt-2 text-lg">{t("whereBody")}</p>
          <div className="mt-6 flex max-w-[640px] flex-col gap-3 sm:flex-row">
            <input ref={input} id="proven-place" required maxLength={MAX_PLACE} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeExample")} className="h-14 w-full shrink-0 rounded-full border border-[#8C968F] bg-white px-6 text-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-seagrass sm:w-auto sm:min-w-0 sm:flex-1 sm:shrink" />
            <button className={`${PILL} ${PILL_DARK} h-14 justify-center`}>{t("show")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
