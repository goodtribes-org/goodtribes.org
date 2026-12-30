"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { INPUT, LABEL } from "@/components/ekonomi/parts";
import { LIGHT, MAIN } from "@/components/resan/styles";
import { useRouter } from "@/i18n/navigation";
import { proposePartnership, respondToPartnership, revokePartnership } from "@/lib/actions/partnerships";

function useRun() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "sent" | "failed">("idle");
  const [pending, start] = useTransition();
  const run = (action: () => Promise<unknown>) => start(async () => { try { await action(); setState("sent"); router.refresh(); } catch { setState("failed"); } });
  return { state, pending, run };
}
const BAD = "m-0 mt-2 text-[16px] font-semibold text-[#A83A00]";

export function AnswerPartner({ id, name }: { id: string; name: string }) {
  const t = useTranslations("OnePlace.partners");
  const { state, pending, run } = useRun();
  return <div><div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={pending} aria-label={`${t("yes")}: ${name}`} onClick={() => run(() => respondToPartnership(id, "active"))} className={`${MAIN} disabled:opacity-60`}>{t("yes")}</button><button type="button" disabled={pending} aria-label={`${t("no")}: ${name}`} onClick={() => run(() => respondToPartnership(id, "declined"))} className={`${LIGHT} !min-h-12 disabled:opacity-60`}>{t("no")}</button></div>{state === "failed" && <p role="alert" className={BAD}>{t("failed")}</p>}</div>;
}

export function EndPartner({ id, name }: { id: string; name: string }) {
  const t = useTranslations("OnePlace.partners");
  const { state, pending, run } = useRun();
  return <div><button type="button" disabled={pending} aria-label={`${t("end")}: ${name}`} onClick={() => { if (window.confirm(t("endAsk", { name }))) run(() => revokePartnership(id)); }} className="min-h-11 text-[16px] font-semibold text-[#A83A00] underline underline-offset-4 disabled:opacity-60">{t("end")}</button>{state === "failed" && <p role="alert" className={BAD}>{t("failed")}</p>}</div>;
}

/** The question to an organisation: which one, how, and a few words. */
export function AskPartner({ slug, orgs }: { slug: string; orgs: { slug: string; name: string }[] }) {
  const t = useTranslations("OnePlace.partners");
  const { state, pending, run } = useRun();
  if (state === "sent") return <p role="status" className="m-0 mt-4 text-[17px] font-semibold">{t("sent")}</p>;
  return (
    <form className="mt-4 max-w-[720px] flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => proposePartnership("project", String(f.get("org")), slug, String(f.get("type")), String(f.get("more") ?? "").trim() || null)); }}>
      <div><label htmlFor="vilken" className={LABEL}>{t("which")}</label><select id="vilken" name="org" required defaultValue="" className={INPUT}><option value="" disabled>{t("pick")}</option>{orgs.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select></div>
      <fieldset className="m-0 border-0 p-0"><legend className={`${LABEL} p-0`}>{t("how")}</legend>{(["partner", "sponsor", "supporter"] as const).map((k) => <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 text-[17px]"><input type="radio" name="type" value={k} defaultChecked={k === "partner"} className="h-5 w-5 accent-[var(--c)]" />{t(k)}</label>)}</fieldset>
      <div><label htmlFor="mer" className={LABEL}>{t("more")}</label><textarea id="mer" name="more" rows={3} maxLength={1000} className={INPUT} /></div>
      <button type="submit" disabled={pending} className={`${MAIN} self-start disabled:opacity-60`}>{t("send")}</button>
      {state === "failed" && <p role="alert" className={BAD}>{t("failed")}</p>}
    </form>
  );
}
