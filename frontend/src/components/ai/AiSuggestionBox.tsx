"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import AgentFace from "./AgentFace";
import { AGENT_LOOKS } from "@/lib/agentLooks";
import type { AiAgentRole } from "@/lib/aiTasks";
import { ignoreAiSuggestion, applyAiSuggestion } from "@/lib/actions/aiSuggestions";

const quiet = "min-h-8 rounded-full border border-[#C9D3CD] bg-white px-3 font-semibold text-dark-slate hover:border-action hover:text-action disabled:opacity-50";

/**
 * An AI suggestion shown next to a field instead of written into it
 * ("AI hjälper mig", or a field that already has human text). The human
 * decides: Använd (put it in as-is), Använd delar (open the editor with the
 * suggestion to adapt), or Ignorera.
 */
export default function AiSuggestionBox({
  suggestion,
  canEdit,
  onUseParts,
}: {
  suggestion: { id: string; content: string; author?: string | null; role?: AiAgentRole | null };
  canEdit: boolean;
  onUseParts: () => void;
}) {
  const t = useTranslations("AiSuggestion");
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();
  if (hidden) return null;

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        await action();
        setHidden(true);
      } catch {
        // leave it visible; the user can try again
      }
    });
  }

  // In the colour of the one who suggests (#942), with the arrow at the field.
  const tint = suggestion.role ? AGENT_LOOKS[suggestion.role].tint : "#FFE5CC";
  return (
    <div className="relative mt-3 rounded-2xl p-3 text-dark-slate" style={{ background: tint }}>
      <span aria-hidden className="absolute -top-1.5 left-6 h-3 w-3 rotate-45" style={{ background: tint }} />
      <div className="flex items-center gap-2">
        {suggestion.role && <AgentFace role={suggestion.role} size={32} />}
        <p className="m-0 min-w-0 text-xs">{suggestion.author ? t("labelFrom", { name: suggestion.author }) : t("label")}</p>
      </div>
      <p className="mb-0 mt-1.5 whitespace-pre-wrap text-sm leading-snug">{suggestion.content}</p>
      {canEdit && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
          <button type="button" disabled={pending} onClick={() => run(() => applyAiSuggestion(suggestion.id))} className="min-h-8 rounded-full bg-action px-3 font-bold text-white hover:bg-action-hover disabled:opacity-50">
            {t("use")}
          </button>
          <button type="button" disabled={pending} onClick={onUseParts} className={quiet}>
            {t("useParts")}
          </button>
          <button type="button" disabled={pending} onClick={() => run(() => ignoreAiSuggestion(suggestion.id))} className={quiet}>
            {t("ignore")}
          </button>
        </div>
      )}
    </div>
  );
}
