"use client";

import type { ReactNode } from "react";

/** A button that removes something, after a question. */
export default function AskFirst({ action, question, label, children }: { action: () => Promise<void>; question: string; label: string; children: ReactNode }) {
  return (
    <form action={action} onSubmit={(e) => { if (!window.confirm(question)) e.preventDefault(); }}>
      <button type="submit" aria-label={label} className="min-h-11 text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{children}</button>
    </form>
  );
}
