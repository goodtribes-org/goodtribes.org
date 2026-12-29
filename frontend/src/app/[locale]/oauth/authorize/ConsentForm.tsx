"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Eye, HandHelping, KeyRound, Pencil, ShieldCheck } from "lucide-react";
import type { AssistantScopeName } from "@/lib/assistantOAuthRules";
import { answerAssistant } from "./actions";

export default function ConsentForm(props: { clientName: string; userName: string; clientId: string; redirectUri: string; codeChallenge: string; state: string | null; scope: AssistantScopeName; canHelp: boolean; host: string }) {
  const t = useTranslations("AssistantConnect");
  const [scope, setScope] = useState<AssistantScopeName>(props.scope);
  const [off, setOff] = useState(false);
  const [pending, start] = useTransition();
  const answer = (approve: boolean) => start(async () => {
    const res = await answerAssistant({ clientId: props.clientId, redirectUri: props.redirectUri, codeChallenge: props.codeChallenge, state: props.state, scope, approve });
    if (res?.helpOff) setOff(true);
  });
  const options: [AssistantScopeName, string, string, typeof Eye][] = [
    ["READ", t("scopeRead"), t("scopeReadHelp"), Eye],
    ["SUGGEST", t("scopeSuggest"), t("scopeSuggestHelp"), Pencil],
    ...(props.canHelp ? [["HELP", t("scopeHelp"), t("scopeHelpHelp"), HandHelping] as [AssistantScopeName, string, string, typeof Eye]] : []),
  ];
  return (
    <div className="rounded-2xl border border-[#E4E4DF] bg-white p-7">
      <div className="flex items-center gap-2 text-[13px] font-bold text-dark-slate/60"><KeyRound size={15} /> goodtribes.org</div>
      <h1 className="mt-3 text-xl font-bold text-dark-slate">{t("consentTitle", { client: props.clientName })}</h1>
      <p className="mt-1 text-[14px] text-dark-slate/70">{t(scope === "HELP" ? "consentIntroHelp" : "consentIntro", { name: props.userName })}</p>
      <p className="mt-1 text-[12px] text-dark-slate/50">{t("consentReturn", { host: props.host })}</p>
      <div className="mt-5 space-y-2">
        {options.map(([v, label, help, Icon]) => (
          <label key={v} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${scope === v ? "border-[#253331] bg-[#F7F7F4]" : "border-[#E4E4DF]"}`}>
            <input type="radio" name="scope" checked={scope === v} onChange={() => setScope(v)} className="mt-1" />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-dark-slate"><Icon size={14} className="shrink-0" /> {label}</span>
              <span className="text-[13px] text-dark-slate/65">{help}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFF7E8] p-3 text-[12px] text-dark-slate/75">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-amber-700" />
        {t("neverDo")}
      </div>
      <p role="alert" className="mt-4 text-[14px] font-semibold text-[#A32D2D] empty:hidden">{off ? t("helpOff") : ""}</p>
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={pending} onClick={() => answer(true)} className="flex-1 rounded-lg bg-coral px-4 py-2.5 text-[14px] font-bold text-white disabled:opacity-50">{t("approve")}</button>
        <button type="button" disabled={pending} onClick={() => answer(false)} className="rounded-lg border border-[#E4E4DF] px-4 py-2.5 text-[14px] font-semibold text-dark-slate">{t("deny")}</button>
      </div>
    </div>
  );
}
