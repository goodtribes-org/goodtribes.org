"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { undoAgentActionAction } from "./actions";

export default function UndoButton({ id, label }: { id: string; label: string }) {
  const t = useTranslations("AgentActionsAdminPage");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(t("confirmUndo", { label }))) return;
          start(async () => {
            const res = await undoAgentActionAction(id);
            setError(!("ok" in res));
          });
        }}
        className="rounded-full border border-watermelon/40 px-3 py-1 text-xs font-semibold text-watermelon hover:bg-watermelon/5 disabled:opacity-40"
      >
        {label}
      </button>
      {error && <span className="text-xs text-watermelon">{t("undoFailed")}</span>}
    </span>
  );
}
