"use client";

// Förslag från agenterna (steg 14b, #526): what the background agents noticed,
// each waiting for a person in the team to approve or remove it.

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import AgentFace from "@/components/ai/AgentFace";
import type { AiAgentRole } from "@/lib/aiTasks";
import { acceptAgentSuggestion, dismissAgentSuggestion } from "./agent-actions";

const SUB = "#4A514D";

export type AgentSuggestionItem = {
  id: string;
  kind: "STUCK_PROJECT" | "STUCK_CARD" | "SUMMARY" | "NEXT_CARD";
  role: AiAgentRole | null;
  roleName: string;
  title: string;
  body: string | null;
  cardId: string | null;
  stepLabel: string | null;
};

export default function AgentSuggestions({ base, items }: { base: string; items: AgentSuggestionItem[] }) {
  const t = useTranslations("AgentSuggestions");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (items.length === 0) return null;

  const act = (id: string, fn: (id: string) => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(id);
    startTransition(async () => {
      const res = await fn(id);
      setBusy(null);
      if (!res.ok) setError(res.error === "handled" ? t("handled") : t("error"));
      else setError(null);
      router.refresh();
    });
  };

  const text = (s: AgentSuggestionItem) => {
    switch (s.kind) {
      case "STUCK_PROJECT":
        return { head: t("stillHead", { days: Number(s.body) || 14 }), sub: t("stillSub") };
      case "STUCK_CARD":
        return { head: t("stuckHead", { title: s.title }), sub: t("stuckSub") };
      case "SUMMARY":
        return { head: t("summaryHead", { count: Number(s.title) || 0 }), sub: null };
      case "NEXT_CARD":
        return { head: s.title, sub: s.stepLabel ? t("nextCardStep", { step: s.stepLabel }) : null };
    }
  };
  const acceptLabel: Record<AgentSuggestionItem["kind"], string> = {
    STUCK_PROJECT: t("acceptStill"),
    STUCK_CARD: t("acceptStuck"),
    SUMMARY: t("acceptSummary"),
    NEXT_CARD: t("acceptNextCard"),
  };

  return (
    <section className="rounded-[22px] bg-white p-5 shadow-[0_1px_2px_rgba(18,72,108,.06),0_10px_30px_-14px_rgba(18,72,108,.28)]" aria-labelledby="agent-suggestions">
      <h2 id="agent-suggestions" className="m-0 text-lg font-bold text-dark-slate">{t("title")}</h2>
      <p className="m-0 mt-0.5 text-sm" style={{ color: SUB }}>{t("notHuman")}</p>
      <ul className="m-0 mt-4 list-none space-y-4 p-0">
        {items.map((s) => {
          const { head, sub } = text(s);
          return (
            <li key={s.id} className="flex gap-3 border-t border-[#DADDD8] pt-4 first:border-t-0 first:pt-0">
              {s.role && <AgentFace role={s.role} size={44} />}
              <div className="min-w-0 flex-1">
              <p className="m-0 text-[13px]" style={{ color: SUB }}>{s.roleName}</p>
              <p className="m-0 text-[15px] font-semibold leading-snug text-dark-slate">{head}</p>
              {sub && <p className="m-0 mt-0.5 text-sm leading-snug" style={{ color: SUB }}>{sub}</p>}
              {(s.kind === "SUMMARY" || s.kind === "NEXT_CARD") && s.body && (
                <p className="m-0 mt-1.5 whitespace-pre-line text-sm leading-snug text-dark-slate">{s.body}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(s.id, acceptAgentSuggestion)}
                  className="min-h-9 rounded-full bg-action px-4 text-sm font-bold text-white hover:bg-action-hover disabled:opacity-60"
                >
                  {busy === s.id ? "…" : acceptLabel[s.kind]}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(s.id, dismissAgentSuggestion)}
                  className="min-h-9 rounded-full border border-[#C9D3CD] bg-white px-4 text-sm font-semibold text-dark-slate hover:border-action hover:text-action disabled:opacity-60"
                >
                  {t("dismiss")}
                </button>
                {s.kind === "STUCK_CARD" && s.cardId && (
                  <Link href={`${base}/tasks?card=${s.cardId}`} className="text-sm underline" style={{ color: SUB }}>{t("openCard")}</Link>
                )}
                {s.kind === "STUCK_PROJECT" && (
                  <Link href={`${base}/tasks`} className="text-sm underline" style={{ color: SUB }}>{t("openBoard")}</Link>
                )}
              </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p className="m-0 mt-2 text-sm" style={{ color: "#B42318" }} role="alert">{error}</p>}
    </section>
  );
}
