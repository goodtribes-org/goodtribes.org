"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { givePromise } from "@/app/[locale]/projects/[slug]/(workspace)/funding/actions";
import { LIGHT, MAIN } from "@/components/resan/styles";
import { formatCurrency } from "@/lib/currency";
import { HINT, INPUT, LABEL } from "./parts";

export type Tier = { id: string; title: string; description: string | null; minAmount: number; left: number | null };

/** The least the card payment takes; a promise may be any amount. */
const LEAST = 10;

/** How one gives (#1073): by card when the project can take cards, otherwise a promise the team follows up. */
export default function Give({ campaignId, slug, currency, tiers, card, fee }: { campaignId: string; slug: string; currency: string; tiers: Tier[]; card: boolean; fee: number }) {
  const t = useTranslations("OnePlace.money");
  const locale = useLocale();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [tier, setTier] = useState("");
  const [message, setMessage] = useState("");
  const [said, setSaid] = useState<"thanks" | "failed" | "low" | null>(null);
  const [pending, start] = useTransition();
  const fmt = (n: number) => formatCurrency(n, currency, locale);
  const n = Number(amount.replace(/\s/g, ""));
  const least = Math.max(tiers.find((x) => x.id === tier)?.minAmount ?? 1, card ? LEAST : 1);
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isInteger(n) || n < least) return setSaid("low");
    setSaid(null);
    start(async () => {
      if (card) {
        const url = await fetch("/api/stripe/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, amount: n, currency, message: message.trim() || null, rewardTierId: tier || null }) })
          .then(async (r) => (r.ok ? ((await r.json()) as { url?: string }).url : undefined)).catch(() => undefined);
        if (url) window.location.href = url;
        else setSaid("failed");
        return;
      }
      const form = new FormData();
      form.set("amount", String(n));
      form.set("message", message);
      form.set("rewardTierId", tier);
      const ok = await givePromise(campaignId, slug, form).catch(() => false);
      setSaid(ok ? "thanks" : "failed");
      if (!ok) return;
      setAmount(""); setTier(""); setMessage("");
      router.refresh();
    });
  };
  return (
    <form onSubmit={send} data-give noValidate className="mt-3 max-w-[560px]">
      <p className="m-0 text-[17px] leading-relaxed">{t(card ? "byCard" : "byPromise", { fee })}</p>
      {tiers.length > 0 && (
        <fieldset className="m-0 mt-4 border-0 p-0">
          <legend className="p-0 text-[16px] font-semibold">{t("rewards")}</legend>
          <div className="mt-2 divide-y divide-dark-slate/15 border-y border-dark-slate/15">
            {[{ id: "", title: t("noReward"), description: null, minAmount: 0, left: null } as Tier, ...tiers].map((x) => (
              <label key={x.id} className={`flex min-h-12 items-start gap-3 py-3 ${x.left === 0 ? "opacity-70" : "cursor-pointer"}`}>
                <input type="radio" name="tier" value={x.id} checked={tier === x.id} disabled={x.left === 0} onChange={() => { setTier(x.id); if (x.minAmount > (n || 0)) setAmount(String(x.minAmount)); }} className="mt-1 h-5 w-5 shrink-0 accent-[var(--c)]" />
                <span className="min-w-0 flex-1 text-[16px]"><span className="font-semibold">{x.title}</span>{x.description && <span className="block">{x.description}</span>}{x.left !== null && <span className="block text-[15px] text-dark-slate/85">{t("rewardLeft", { count: x.left })}</span>}</span>
                {x.minAmount > 0 && <span className="shrink-0 text-[16px] font-semibold">{t("from", { sum: fmt(x.minAmount) })}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className={`${LABEL} mt-4`}>{t("amount", { currency })}<input name="amount" inputMode="numeric" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={said === "low"} className={`${INPUT} max-w-[220px]`} /></label>
      <label className={`${LABEL} mt-4`}>{t("greeting")}<textarea name="message" rows={2} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} className={INPUT} /></label>
      <p className={HINT}>{t("greetingHint")}</p>
      <button type="submit" disabled={pending} className={`${MAIN} mt-4 disabled:opacity-60`}>{pending ? t("sending") : t(card ? "toPay" : "promise")}</button>
      <p role="status" className="m-0 mt-3 min-h-6 text-[16px] font-semibold">{said === "low" ? t("tooLow", { sum: fmt(least) }) : said ? t(said === "failed" ? "giveFailed" : "giveThanks") : ""}</p>
    </form>
  );
}

/** The lead connects the account the card payments go to. */
export function ConnectCards({ campaignId, slug, begun }: { campaignId: string; slug: string; begun: boolean }) {
  const t = useTranslations("OnePlace.money");
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const go = () => start(async () => {
    setFailed(false);
    const url = await fetch("/api/stripe/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, slug }) })
      .then(async (r) => (r.ok ? ((await r.json()) as { url?: string }).url : undefined)).catch(() => undefined);
    if (url) window.location.href = url;
    else setFailed(true);
  });
  return <div className="mt-4"><p className="m-0 text-[16px]">{t(begun ? "cardsBegun" : "cardsNot")}</p><button type="button" disabled={pending} onClick={go} className={`${LIGHT} mt-2`}>{t(begun ? "cardsGoOn" : "cardsStart")}</button>{failed && <p role="alert" className="m-0 mt-2 text-[16px] font-semibold">{t("failed")}</p>}</div>;
}
