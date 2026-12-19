"use client";

// Förslag från agenterna (steg 14b, #526): what the background agents noticed,
// each waiting for a person in the team to approve or remove it.

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { acceptAgentSuggestion, dismissAgentSuggestion } from "./agent-actions";

const LINE = "#E4E4DF";
const SUB = "#6B726E";
const ACCENT = "#E8531F";

export type AgentSuggestionItem = {
  id: string;
  kind: "STUCK_PROJECT" | "STUCK_CARD" | "SUMMARY" | "NEXT_CARD";
  role: string;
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
    <section className="rounded-xl border bg-white p-4" style={{ borderColor: LINE }} aria-labelledby="agent-suggestions">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="agent-suggestions" className="m-0 text-[15px] font-bold" style={{ color: ACCENT }}>{t("title")}</h2>
        <span className="text-xs" style={{ color: SUB }}>{t("notHuman")}</span>
      </div>
      <ul className="m-0 mt-3 list-none space-y-3 p-0">
        {items.map((s) => {
          const { head, sub } = text(s);
          return (
            <li key={s.id} className="border-t pt-3 first:border-t-0 first:pt-0" style={{ borderColor: "#EFECE5" }}>
              <p className="m-0 text-xs font-semibold" style={{ color: SUB }}>{s.roleName}</p>
              <p className="m-0 mt-0.5 text-sm font-semibold text-dark-slate">{head}</p>
              {sub && <p className="m-0 mt-0.5 text-[13px]" style={{ color: SUB }}>{sub}</p>}
              {(s.kind === "SUMMARY" || s.kind === "NEXT_CARD") && s.body && (
                <p className="m-0 mt-1.5 whitespace-pre-line text-[13px] leading-snug text-dark-slate">{s.body}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(s.id, acceptAgentSuggestion)}
                  className="rounded-lg px-3 py-1 text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: ACCENT }}
                >
                  {busy === s.id ? "…" : acceptLabel[s.kind]}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(s.id, dismissAgentSuggestion)}
                  className="rounded-lg border bg-white px-3 py-1 text-sm font-semibold text-dark-slate disabled:opacity-60"
                  style={{ borderColor: LINE }}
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
            </li>
          );
        })}
      </ul>
      {error && <p className="m-0 mt-2 text-sm" style={{ color: "#B42318" }} role="alert">{error}</p>}
    </section>
  );
}
