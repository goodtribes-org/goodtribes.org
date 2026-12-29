"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Bot, Copy } from "lucide-react";
import { disconnectAssistant, setAssistantScope } from "./connection-actions";

export function CopyAddress({ url }: { url: string }) {
  const t = useTranslations("AssistantConnect");
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <code className="rounded-lg border border-[#E4E4DF] bg-[#F7F7F4] px-3 py-2 font-mono text-[13px] text-dark-slate">{url}</code>
      <button type="button" onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))} className="inline-flex items-center gap-1.5 rounded-lg bg-[#253331] px-3 py-2 text-[13px] font-bold text-white">
        <Copy size={14} /> {copied ? t("copied") : t("copyAddress")}
      </button>
    </div>
  );
}

export type ConnectionRow = { id: string; client: string; scope: "READ" | "SUGGEST" | "HELP"; created: string; lastUsed: string | null; actions: number };

export function ConnectionList({ rows, canHelp }: { rows: ConnectionRow[]; canHelp: boolean }) {
  const t = useTranslations("AssistantConnect");
  const [pending, start] = useTransition();
  if (rows.length === 0) return <p className="mt-2 text-[14px] text-dark-slate/60">{t("noConnections")}</p>;
  return (
    <div className="mt-3 divide-y divide-[#EFEFEA]">
      {rows.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-[14px]">
          <Bot size={18} className="text-[#3E6B61]" />
          <div className="min-w-[12rem] flex-1">
            <div className="font-semibold text-dark-slate">{c.client}</div>
            <div className="text-[12px] text-dark-slate/55">{t("connectionMeta", { created: c.created, lastUsed: c.lastUsed ?? t("never"), actions: c.actions })}</div>
          </div>
          <select disabled={pending} aria-label={t("scopeLabel", { client: c.client })} value={c.scope} onChange={(e) => start(() => setAssistantScope(c.id, e.target.value as ConnectionRow["scope"]))} className="rounded-lg border border-[#E4E4DF] px-2 py-1.5 text-[13px]">
            <option value="READ">{t("scopeRead")}</option>
            <option value="SUGGEST">{t("scopeSuggest")}</option>
            {(canHelp || c.scope === "HELP") && <option value="HELP">{t("scopeHelp")}</option>}
          </select>
          <button type="button" disabled={pending} onClick={() => start(() => disconnectAssistant(c.id))} className="text-[13px] font-semibold text-red-700 hover:underline">{t("disconnect")}</button>
        </div>
      ))}
    </div>
  );
}
