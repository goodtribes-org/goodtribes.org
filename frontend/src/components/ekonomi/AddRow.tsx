"use client";

import { useRef, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { addRow } from "@/app/money-actions";
import { type MoneyPageData, kindsFor } from "@/lib/moneyRules";
import { CARD, FIELD, GREEN, H2, LINK, OUTLINE, QUIET, WRONG } from "./look";
import { MAIN } from "@/components/resan/styles";
import { Mine } from "./Row";

const EMPTY = { kind: "", kr: "", day: "", title: "", why: "", paperUrl: "" };
const whole = (s: string) => (/^\d+$/.test(s.replace(/\s/g, "")) ? Number(s.replace(/\s/g, "")) : NaN);

/** Writes down something that has already happened. No money moves from here, and the form says so. */
export default function AddRow({ data, plain = false }: { data: MoneyPageData; plain?: boolean }) {
  const t = useTranslations("Money");
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(EMPTY);
  const [pay, setPay] = useState<Record<string, string>>({});
  const [clean, setClean] = useState(false);
  const [note, setNote] = useState<{ text: string; wrong: boolean } | null>(null);
  const [busy, start] = useTransition();
  const said = useRef<HTMLParagraphElement>(null);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const isOut = !!v.kind && v.kind !== "IN";
  const people = v.kind === "WORK" ? Object.entries(pay).filter(([, a]) => a.trim()) : [];
  const save = () =>
    start(async () => {
      const r = await addRow(data.projectId, { ...v, kr: whole(v.kr), payees: people.map(([userId, a]) => ({ userId, amount: whole(a) })), gainsNothing: clean }).catch(() => ({ error: "failed" as const }));
      if ("error" in r) setNote({ text: t.has(`error.${r.error}`) ? t(`error.${r.error}`) : t("error.failed"), wrong: true });
      else { setNote({ text: r.waiting ? t("savedWaiting") : t("saved"), wrong: false }); setV(EMPTY); setPay({}); setClean(false); setOpen(false); }
      setTimeout(() => said.current?.focus(), 30);
    });
  return (
    <section className={plain ? "mt-7" : CARD}>
      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setNote(null); }} className={plain ? MAIN : OUTLINE}><Plus aria-hidden size={18} />{t("add")}</button>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-5 [&>*]:min-w-0">
          <div><h2 className={H2}>{t("addHeading")}</h2><p className={`m-0 mt-2 text-[16px] ${QUIET}`}>{t("addIntro")}</p></div>
          <fieldset className="m-0 border-0 p-0"><legend className="p-0 text-[16px] font-bold">{t("addKind")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">{kindsFor(data.projectId).map((k) => <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full border-2 px-4 text-[16px] font-semibold ${v.kind === k ? "border-[#115C43] bg-[#EAF5EF]" : "border-[#C9D4CE]"}`}><input type="radio" name="kind" value={k} checked={v.kind === k} onChange={set("kind")} className="h-4 w-4 accent-[#115C43]" />{t(`kind.${k}`)}</label>)}</div>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-[16px] font-bold">{t("addKr")}<input inputMode="numeric" value={v.kr} onChange={set("kr")} className={FIELD} /></label>
            <label className="block text-[16px] font-bold">{t("addDay")}<input type="date" value={v.day} onChange={set("day")} className={FIELD} /></label>
          </div>
          <label className="block text-[16px] font-bold">{t("addTitle")}<input value={v.title} maxLength={120} onChange={set("title")} className={FIELD} /></label>
          <label className="block text-[16px] font-bold">{t("addWhy")}<textarea rows={2} maxLength={1000} value={v.why} onChange={set("why")} className={`${FIELD} field-sizing-content`} /><span className={`mt-1 block text-[15px] font-normal ${QUIET}`}>{t("addWhyHint")}</span></label>
          {v.kind === "WORK" && data.members.length > 0 && (
            <fieldset className="m-0 rounded-2xl border-2 border-[#1F5F9E] p-4 sm:p-5"><legend className="px-2 text-[16px] font-bold text-[#1F5F9E]">{t("addPayees")}</legend>
              <p className={`m-0 text-[15px] ${QUIET}`}>{t("addPayeesHint")}</p>
              {data.members.map((m) => <label key={m.id} className="mt-3 flex items-center justify-between gap-4 text-[16px]"><span className="min-w-0 [overflow-wrap:anywhere]">{m.name}</span><span className="flex shrink-0 items-center gap-2"><input inputMode="numeric" value={pay[m.id] ?? ""} onChange={(e) => setPay({ ...pay, [m.id]: e.target.value })} className={`${FIELD} !mt-0 !w-32 text-right`} />kr</span></label>)}
            </fieldset>
          )}
          <label className="block text-[16px] font-bold">{t("addPaper")}<input type="url" inputMode="url" placeholder="https://" value={v.paperUrl} onChange={set("paperUrl")} className={FIELD} /><span className={`mt-1 block text-[15px] font-normal ${QUIET}`}>{t("addPaperHint")}</span></label>
          {isOut && <div><Mine checked={clean} set={setClean} label={t("gainsNothing")} /><p className={`m-0 text-[15px] ${QUIET}`}>{t("gainsHint")}</p></div>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1"><button type="submit" disabled={busy} className={GREEN}>{isOut ? t("addSendOut") : t("addSend")}</button><button type="button" onClick={() => { setOpen(false); setNote(null); }} className={LINK}>{t("cancel")}</button></div>
        </form>
      )}
      <p ref={said} role="status" tabIndex={-1} className={note ? `${note.wrong ? WRONG : "m-0 text-[16px] font-semibold text-[#115C43]"} mt-4 outline-none` : "sr-only"}>{note?.text}</p>
    </section>
  );
}
