"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveCalendarEvent } from "@/app/[locale]/projects/[slug]/(workspace)/calendar/actions";
import { useRouter } from "@/i18n/navigation";
import { HINT, INPUT, LABEL } from "@/components/ekonomi/parts";
import { LIGHT, MAIN } from "@/components/resan/styles";

/** Something for the calendar: what, which kind, the day and the time if there is one. */
export default function AddEvent({ slug, day, shown, onDone }: { slug: string; day: string; shown: string[]; onDone: (day: string | null) => void }) {
  const t = useTranslations("OnePlace.calendar");
  const router = useRouter();
  const [kind, setKind] = useState("meeting");
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.scrollIntoView({ block: "nearest" });
    form.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), on = String(f.get("day")), at = String(f.get("from") ?? ""), to = String(f.get("to") ?? "");
    f.set("type", kind);
    f.set("dueDate", on);
    f.set("startsAt", at ? `${on}T${at}` : on);
    if (at && to) f.set("endsAt", `${on}T${to}`);
    setFailed(false);
    start(async () => {
      const res = await saveCalendarEvent(slug, f).catch(() => ({ error: true as const }));
      if ("error" in res) return setFailed(true);
      if (shown.includes(on)) {
        router.refresh();
        onDone(on);
      } else {
        onDone(null);
        router.push(`/projects/${slug}/calendar?year=${on.slice(0, 4)}&month=${Number(on.slice(5, 7))}`);
      }
    });
  };
  const timed = kind === "meeting" || kind === "custom";
  return (
    <form ref={form} onSubmit={submit} aria-label={t("add")} className="mt-5 max-w-[620px] scroll-mt-28 space-y-5 border-y border-dark-slate/15 py-6">
      <label className={LABEL}>{t("what")}<input name="title" required maxLength={200} className={INPUT} /></label>
      <label className={LABEL}>{t("which")}<select value={kind} onChange={(e) => setKind(e.target.value)} className={INPUT}>{(["meeting", "custom", "deadline", "milestone"] as const).map((k) => <option key={k} value={k}>{t(`add_${k}`)}</option>)}</select><span className={HINT}>{t(`hint_${kind as "meeting"}`)}</span></label>
      <div className="flex flex-wrap gap-4">
        <label className={`${LABEL} min-w-[170px] flex-1`}>{t("when")}<input name="day" type="date" required defaultValue={day} className={INPUT} /></label>
        {timed && <><label className={`${LABEL} min-w-[120px] flex-1`}>{t("from")}<input name="from" type="time" className={INPUT} /></label><label className={`${LABEL} min-w-[120px] flex-1`}>{t("to")}<input name="to" type="time" className={INPUT} /></label></>}
      </div>
      <label className={LABEL}>{t("details")}<textarea name="description" rows={2} maxLength={2000} className={INPUT} /></label>
      {failed && <p role="alert" className="m-0 text-[16px]">{t("failed")}</p>}
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={pending} className={MAIN}>{t(pending ? "saving" : "save")}</button><button type="button" onClick={() => onDone(null)} className={LIGHT}>{t("cancel")}</button></div>
    </form>
  );
}
