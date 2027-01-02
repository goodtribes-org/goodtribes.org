"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { GREEN, LINE, LINK, QUIET } from "@/components/provresa/look";
import type { Journey } from "@/lib/testJourneys";
import { LAST, QUESTIONS } from "@/lib/testJourneyRules";
import { addJourney, removeJourney } from "./actions";

type Row = Pick<Journey, "id" | "number" | "token" | "watch" | "notes"> & { openUntil: string; deleteAt: string; started: boolean; finished: boolean; stopped: boolean; wiped: boolean };
const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });
const time = (s: number) => (s < 60 ? `${s} sek` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sek` : ""}`);
const H = newHomeDisplayFont.className;
const PAGES: Record<string, string> = { "/": "Startsidan", "/forverkliga": "Förverkliga", "/micro-tasks": "Uppgifter", "/projects": "Upptäck", "/projects/new": "Berätta om drömmen", "/projects/[slug]": "Ett projekt", "/projects/[slug]/arbetsyta": "Projektets arbetsyta", "/projects/[slug]/borja": "Frågorna efter starten", "/ideas": "Öppna drömmar", "/login": "Logga in", "/welcome": "Välkommen", "/how-it-works": "Så fungerar det", "/about": "Om GoodTribes", "/my-goodtribes": "Mitt GoodTribes", "/org": "Organisationer", "/challenges": "Utmaningar", "/utlysningar": "Utlysningar" };
const nameOf = (p: string) => PAGES[p] ?? p;

/** A page is told when it's left, often after the answer about it: the walk first, then what they said. The same page twice in a row is one. */
function inOrder(notes: Row["notes"]): Row["notes"] {
  const walk: Row["notes"] = [];
  for (const n of notes) {
    if (n.kind !== "PAGE") continue;
    const last = walk[walk.length - 1];
    if (last?.page === n.page) walk[walk.length - 1] = { ...last, seconds: (last.seconds ?? 0) + (n.seconds ?? 0) };
    else walk.push(n);
  }
  return [...walk, ...notes.filter((n) => n.kind === "STUCK"), ...notes.filter((n) => n.kind === "ANSWER" || n.kind === "SKIPPED")];
}

export default function Journeys({ base, journeys }: { base: string; journeys: Row[] }) {
  const [until, setUntil] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    setFailed(false);
    start(async () => setFailed(!(await addJourney(until).catch(() => false))));
  };
  return (
    <div className="max-w-[820px] text-[#1B2F2A]">
      <h1 className={`${H} m-0 text-[32px] font-bold leading-tight`}>Provresor</h1>
      <p className="m-0 mt-2 max-w-[60ch] text-[17px] leading-7">Gör en länk per person och skicka den själv. Coachen håller i samtalet, och här läser du hur det gick. Skriv ner för dig själv vem som fick vilken länk, för det sparas inte här.</p>
      <form onSubmit={add} className="mt-6 flex flex-wrap items-end gap-3 rounded-3xl bg-white p-5 shadow-sm">
        <label className="text-[16px] font-semibold">Länken fungerar till och med<input type="date" required value={until} onChange={(e) => setUntil(e.target.value)} className="mt-1 block min-h-12 rounded-xl border border-[#7F958B] bg-white px-3 text-[17px] font-normal" /></label>
        <button type="submit" disabled={busy || !until} className={GREEN}>Gör en länk</button>
        <p className={`m-0 basis-full text-[15px] ${QUIET}`}>Svaren raderas elva dagar efter det datumet.</p>
        {failed && <p role="alert" className="m-0 basis-full text-[15px] font-bold text-[#A33B00]">Det gick inte. Välj ett datum från i dag och högst tre månader fram.</p>}
      </form>
      {journeys.length === 0 ? <p className="mt-6 text-[17px]">Här är tomt än så länge.</p> : <ul className="m-0 mt-6 list-none space-y-4 p-0">{journeys.map((j) => <Card key={j.id} j={j} base={base} />)}</ul>}
    </div>
  );
}

function Card({ j, base }: { j: Row; base: string }) {
  const t = useTranslations("TestJourney");
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, start] = useTransition();
  const url = `${base}/provresa/${j.token}`;
  const stuck = j.notes.filter((n) => n.kind === "STUCK").length;
  const seconds = j.notes.reduce((sum, n) => sum + (n.seconds ?? 0), 0);
  const status = j.wiped ? "Personen har raderat sina svar." : !j.started ? `Inte börjat. Länken fungerar till den ${day(j.openUntil)}.` : [j.finished ? (j.stopped ? "Slutade i förtid" : "Klar") : "På väg", j.watch && seconds ? `${time(seconds)} på sidorna` : "", stuck ? `fastnade ${stuck} ${stuck === 1 ? "gång" : "gånger"}` : ""].filter(Boolean).join(", ") + ".";
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false));
  return (
    <li className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
      <h2 className={`${H} m-0 text-[24px] font-bold`}>Provresa {j.number}</h2>
      <p className="m-0 mt-1 text-[16px]">{status}</p>
      {!j.finished && <div className="mt-3 flex flex-wrap items-center gap-3"><input readOnly aria-label={`Länken till provresa ${j.number}`} value={url} onFocus={(e) => e.target.select()} className="min-h-12 min-w-0 flex-1 basis-60 rounded-xl border border-[#C9D9D1] bg-[#F6F9F7] px-3 text-[15px]" /><button type="button" onClick={copy} className={LINE}>{copied ? "Kopierad" : "Kopiera länken"}</button></div>}
      {j.started && !j.wiped && (
        <details className="mt-3" open={j.finished || undefined}>
          <summary className="min-h-11 cursor-pointer py-2 text-[16px] font-semibold text-[#115C43]">Läs hur det gick</summary>
          {!j.watch && <p className={`m-0 text-[15px] ${QUIET}`}>Personen valde att bara visa sina svar.</p>}
          {QUESTIONS.map((_, task) => {
            const notes = inOrder(j.notes.filter((n) => n.task === task));
            if (!notes.length) return null;
            return (
              <section key={task} className="mt-4 border-t border-[#E1E9E5] pt-4">
                <h3 className="m-0 text-[18px] font-bold">{task === LAST ? "Till sist" : t(`name.${task}` as "name.0")}</h3>
                <ul className="m-0 mt-2 list-none space-y-2.5 p-0 text-[16px] leading-6">{notes.map((n) => (
                  <li key={n.id} className="[overflow-wrap:anywhere]">
                    {n.kind === "PAGE" ? <span className="flex justify-between gap-4 border-l-4 border-[#D3EBDD] pl-3"><span>{nameOf(n.page ?? "")}</span><span className={`shrink-0 ${QUIET}`}>{time(n.seconds ?? 0)}</span></span>
                      : n.kind === "STUCK" ? <span className="block whitespace-pre-line rounded-xl border-2 border-[#B84700] px-4 py-2.5"><b className="text-[#A33B00]">Fastnade{n.page ? ` på ${nameOf(n.page)}` : ""}:</b> {n.text}</span>
                      : <><span className={`block text-[15px] ${QUIET}`}>{t(`ask.${n.task}_${n.question}` as "ask.0_0")}</span><span className="block whitespace-pre-line font-semibold">{n.text ?? "Hoppade över"}</span></>}
                  </li>
                ))}</ul>
              </section>
            );
          })}
        </details>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-6"><span className={`text-[15px] ${QUIET}`}>Raderas den {day(j.deleteAt)}.</span>{sure ? <><button type="button" disabled={busy} onClick={() => start(() => removeJourney(j.id))} className={`${LINK} !text-[#A33B00]`}>Ja, ta bort</button><button type="button" onClick={() => setSure(false)} className={LINK}>Behåll</button></> : <button type="button" onClick={() => setSure(true)} className={LINK}>Ta bort</button>}</div>
    </li>
  );
}
