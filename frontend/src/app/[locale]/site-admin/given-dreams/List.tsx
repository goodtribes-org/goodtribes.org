"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { Link, useRouter } from "@/i18n/navigation";
import { type AdminDream, HIDE_REASONS, type Look, givenDreamHref, lookTwice } from "@/lib/givenDreamRules";
import { correct, decide } from "./actions";

const REASON: Record<(typeof HIDE_REASONS)[number], string> = { POINTS_OUT: "Den pekar ut någon", HARMFUL: "Den kan skada någon", UNCLEAR: "Den går inte att förstå", OTHER: "Något annat" };
const LOOK: Record<Look, string> = { contact: "Det står kontaktuppgifter eller en länk i drömmen.", address: "Det kan stå en adress i drömmen.", name: "Det kan stå ett namn i drömmen.", person: "Drömmen kan handla om en viss person." };
const btn = "inline-flex min-h-12 items-center justify-center rounded-full px-7 text-base font-semibold disabled:opacity-50";
const green = `${btn} bg-[#115C43] text-white hover:bg-[#0c4733]`;
const line = `${btn} border-2 border-[#115C43] bg-white text-[#115C43] hover:bg-[#E3F2E9]`;
const quiet = "min-h-11 text-base font-semibold text-[#115C43] underline underline-offset-4";
const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });

function Card({ dream, busy, onDecide, onCorrect }: { dream: AdminDream; busy: boolean; onDecide: (status: AdminDream["status"], reason?: string) => void; onCorrect: (text: string) => void }) {
  const [mode, setMode] = useState<"read" | "why" | "edit">("read");
  const [text, setText] = useState(dream.text);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (mode === "edit") field.current?.focus(); }, [mode]);
  const looks = lookTwice(dream.text);
  return (
    <li className="rounded-3xl border border-[#17302a]/12 bg-white p-5 shadow-sm sm:p-7">
      <p className="text-sm text-[#4d635c]">{day(dream.createdAt)}</p>
      {mode === "edit" ? (
        <form onSubmit={(e) => { e.preventDefault(); onCorrect(text); setMode("read"); }}>
          <label htmlFor={`d-${dream.id}`} className="mt-2 block text-base leading-7 text-[#33504a]">Ta bort namn och rätta stavfel. Ändra inte vad personen drömmer om.</label>
          <textarea ref={field} id={`d-${dream.id}`} rows={3} value={text} onChange={(e) => setText(e.target.value)} className="field-sizing-content mt-2 w-full rounded-2xl border border-[#17302a]/40 p-4 text-lg leading-7 text-[#17302a]" />
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button type="submit" className={green} disabled={busy || !text.trim()}>Klar</button>
            <button type="button" className={quiet} onClick={() => { setText(dream.text); setMode("read"); }}>Avbryt</button>
          </div>
        </form>
      ) : (
        <>
          <h3 className={`${newHomeDisplayFont.className} mt-1 whitespace-pre-line font-bold text-[#17302a] [overflow-wrap:anywhere] ${dream.text.length > 200 ? "text-lg leading-7" : "text-2xl leading-8"}`}>{dream.text}</h3>
          {dream.original && <p className="mt-2 whitespace-pre-line text-base leading-6 text-[#4d635c] [overflow-wrap:anywhere]">Personen skrev: {dream.original}</p>}
          {looks.length > 0 && <p className="mt-4 rounded-2xl bg-[#FFF1D6] px-4 py-3 text-base leading-6 text-[#5b3d00]">{looks.map((l) => LOOK[l]).join(" ")}</p>}
          {mode === "read" ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" className={green} disabled={busy} onClick={() => onDecide("SHOWN")}>Visa</button>
              <button type="button" className={line} disabled={busy} onClick={() => setMode("why")}>Visa inte</button>
              <button type="button" className={`${quiet} sm:ml-2`} disabled={busy} onClick={() => { setText(dream.text); setMode("edit"); }}>Rätta texten</button>
            </div>
          ) : (
            <div role="group" aria-label="Varför ska den inte visas?" className="mt-5">
              <p className="text-lg font-bold text-[#17302a]">Varför ska den inte visas?</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {HIDE_REASONS.map((r) => <button key={r} type="button" disabled={busy} className="min-h-11 rounded-full border border-[#115C43] px-5 text-base font-semibold text-[#115C43] hover:bg-[#E3F2E9]" onClick={() => onDecide("HIDDEN", r)}>{REASON[r]}</button>)}
              </div>
              <button type="button" className={`${quiet} mt-2`} onClick={() => setMode("read")}>Tillbaka</button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

export default function List({ waiting, read }: { waiting: AdminDream[]; read: AdminDream[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  // Before the server's list is back, the last decision is said and can be undone.
  const [last, setLast] = useState<{ id: string; text: string; status: AdminDream["status"] } | null>(null);
  const [missed, setMissed] = useState(false);
  const run = (doIt: () => Promise<boolean>, after?: () => void) => start(async () => {
    const ok = await doIt().catch(() => false);
    setMissed(!ok);
    if (ok) after?.();
    router.refresh();
  });
  const back = (d: { id: string; text: string; status: AdminDream["status"] }) => run(() => decide(d, "WAITING"), () => setLast(null));
  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className={`${newHomeDisplayFont.className} text-4xl font-extrabold tracking-tight text-[#17302a]`}>Bortgivna drömmar</h1>
      <p className="mt-3 text-lg leading-8 text-[#33504a]">De här drömmarna har getts bort utan namn. Ingen ser dem förrän någon av er har läst dem. Visar ni en dröm hamnar den bland Öppna drömmar, där andra kan utveckla den eller starta ett projekt.</p>

      <div role="status" className="mt-6 grid gap-2">
        {missed && <p className="rounded-2xl bg-[#FFF1D6] px-5 py-3 text-base text-[#5b3d00]">Det gick inte att spara. Någon annan kan ha hunnit före, så listan är läst på nytt.</p>}
        {last && !missed && (
          <p className="flex flex-wrap items-center gap-x-4 rounded-2xl bg-[#E3F2E9] px-5 py-2 text-base text-[#17302a]">
            <span>{last.status === "SHOWN" ? "Drömmen visas nu." : "Drömmen visas inte."}</span>
            <button type="button" className={quiet} disabled={busy} onClick={() => back(last)}>Ångra</button>
            {last.status === "SHOWN" && <Link href={givenDreamHref(last.id)} className={`${quiet} inline-flex items-center`}>Se drömmen</Link>}
          </p>
        )}
      </div>

      <h2 className="mt-6 text-xl font-bold text-[#17302a]">{waiting.length ? `${waiting.length} väntar` : "Alla drömmar är lästa"}</h2>
      <ul className="mt-4 grid gap-5">
        {waiting.map((d) => (
          <Card
            key={`${d.id}:${d.text}`}
            dream={d}
            busy={busy}
            onDecide={(status, reason) => run(() => decide(d, status, reason), () => setLast({ id: d.id, text: d.text, status }))}
            onCorrect={(text) => run(() => correct(d, text), () => setLast(null))}
          />
        ))}
      </ul>

      {read.length > 0 && (
        <details className="mt-10 border-t border-[#17302a]/15 pt-5">
          <summary className="min-h-11 cursor-pointer text-lg font-bold text-[#17302a]">Redan lästa ({read.length})</summary>
          <ul className="mt-2 divide-y divide-[#17302a]/12">
            {read.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4">
                <span className="min-w-0 flex-1 basis-72">
                  <span className="line-clamp-3 text-base font-semibold leading-6 text-[#17302a]">{d.text}</span>
                  <span className="block text-sm text-[#4d635c]">
                    {d.status === "SHOWN" ? "Visas" : `Visas inte: ${REASON[d.hideReason ?? "OTHER"].toLowerCase()}`}
                    {d.projects > 0 && `. ${d.projects === 1 ? "Ett projekt" : `${d.projects} projekt`} har startat, även privata räknas`}
                  </span>
                </span>
                {d.status === "SHOWN" && <Link href={givenDreamHref(d.id)} className={`${quiet} inline-flex items-center`}>Se drömmen</Link>}
                <button type="button" className={quiet} disabled={busy} onClick={() => back(d)}>Läs igen</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
