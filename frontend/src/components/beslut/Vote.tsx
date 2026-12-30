"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { LIGHT, MAIN } from "@/components/resan/styles";
import type { Tally } from "@/lib/pollRules";
import { castVote, closePoll } from "@/app/[locale]/projects/[slug]/(workspace)/polls/actions";

// The options with the result in them, and the vote on the same rows (#1073).
// split: several options share one's tokens; otherwise the whole vote goes to one.
export default function Vote({ pollId, slug, options, showResult, canVote, split, tokens, mine, won }: {
  pollId: string; slug: string; options: Tally[]; showResult: boolean; canVote: boolean; split: boolean; tokens: number; mine: { optionId: string; weight: number }[]; won: string | null;
}) {
  const t = useTranslations("OnePlace.decisions");
  const router = useRouter();
  const name = useId();
  const [chosen, setChosen] = useState(mine[0]?.optionId ?? "");
  const [parts, setParts] = useState<Record<string, number>>(Object.fromEntries(mine.map((v) => [v.optionId, v.weight])));
  const [said, setSaid] = useState<"thanks" | "failed" | null>(null);
  const [pending, start] = useTransition();
  const used = Object.values(parts).reduce((n, v) => n + v, 0);
  const ready = split ? used > 0 && used <= tokens : !!chosen;
  const send = () => {
    const votes = split ? Object.entries(parts).filter(([, w]) => w > 0).map(([optionId, weight]) => ({ optionId, weight })) : [{ optionId: chosen, weight: tokens }];
    setSaid(null);
    start(async () => {
      const res = await castVote(pollId, votes, slug).catch(() => ({ error: "failed" }));
      setSaid(res && "error" in res && res.error ? "failed" : "thanks");
      router.refresh();
    });
  };
  const rows = options.map((o) => {
    const own = mine.some((v) => v.optionId === o.id);
    const text = (
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-4"><span className="text-[18px] font-semibold leading-snug">{o.label}{(own || won === o.id) && <Check aria-hidden className="ml-2 inline h-5 w-5 text-[var(--c)]" />}{own && <span className="ml-1 text-[15px] font-medium text-[var(--c)]">{t("yours")}</span>}</span>{showResult && <span className="shrink-0 text-[17px] font-semibold tabular-nums">{t("percent", { pct: o.pct })}</span>}</span>
        {o.description && <span className="block text-[16px] text-dark-slate/85">{o.description}</span>}
        {showResult && <span aria-hidden className="mt-2 block h-2.5 overflow-hidden rounded-full bg-[var(--t)]"><span className="block h-full rounded-full bg-[var(--c)]" style={{ width: `${o.pct}%` }} /></span>}
      </span>
    );
    return (
      <li key={o.id}>
        {!canVote ? <div className="flex items-center gap-4 py-4">{text}</div> : split ? (
          <div className="flex items-center gap-4 py-4">{text}<input type="number" inputMode="numeric" min={0} max={tokens} value={parts[o.id] ?? 0} aria-label={t("share", { label: o.label })} onChange={(e) => { setSaid(null); setParts({ ...parts, [o.id]: Math.max(0, Math.min(tokens, parseInt(e.target.value, 10) || 0)) }); }} className="h-12 w-24 shrink-0 rounded-[10px] bg-white text-center text-[17px] ring-1 ring-dark-slate/40 focus:outline-none focus:ring-2 focus:ring-[var(--c)]" /></div>
        ) : (
          <label className={`flex cursor-pointer items-center gap-4 rounded-lg px-2 py-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--c)] ${chosen === o.id ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}><input type="radio" name={name} checked={chosen === o.id} onChange={() => { setChosen(o.id); setSaid(null); }} className="h-6 w-6 shrink-0 accent-[var(--c)]" />{text}</label>
        )}
      </li>
    );
  });
  const list = <ul className="m-0 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">{rows}</ul>;
  if (!canVote) return <div className="mt-4">{list}</div>;
  return (
    <fieldset className="m-0 mt-5 min-w-0 border-0 p-0">
      <legend className="p-0 pb-2 text-[17px] font-bold">{t("choose")}</legend>
      {split && <p className="m-0 mb-3 text-[16px] text-dark-slate/90">{t("split", { tokens })}</p>}
      {list}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" disabled={!ready || pending} onClick={send} className={`${MAIN} disabled:cursor-not-allowed disabled:opacity-50`}>{pending ? t("sending") : t(mine.length ? "change" : "vote")}</button>
        {split && <span className="text-[16px]">{used > tokens ? t("splitOver", { over: used - tokens }) : t("splitLeft", { left: tokens - used })}</span>}
        <span role="status" className={`text-[16px] font-semibold ${said === "failed" ? "text-[#B42318]" : ""}`}>{said && t(said)}</span>
      </div>
    </fieldset>
  );
}

/** A lead finishes the vote; asked once, on the page. */
export function ClosePoll({ pollId, slug }: { pollId: string; slug: string }) {
  const t = useTranslations("OnePlace.decisions");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={`${LIGHT} mt-6`}>{t("close")}</button>;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <p className="m-0 w-full text-[16px]">{t("closeAsk")}</p>
      <button type="button" autoFocus disabled={pending} onClick={() => start(async () => { const res = await closePoll(pollId, slug).catch(() => ({ error: "failed" })); if ("error" in res && res.error) return setFailed(true); setAsking(false); router.refresh(); })} className={MAIN}>{t("closeYes")}</button>
      <button type="button" onClick={() => setAsking(false)} className={LIGHT}>{t("cancel")}</button>
      {failed && <span role="alert" className="text-[16px] font-semibold text-[#B42318]">{t("failed")}</span>}
    </div>
  );
}
