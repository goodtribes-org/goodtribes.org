import type { ReactNode } from "react";

// Bevis vid grinden (målbilden, steg B, #689): what the team actually found,
// shown at the gate next to the criteria. Shown, never required — the
// decision stays the team's, as every gate says. Each phase page fills it
// with its own evidence; nothing is added up into a score.

export type EvidenceTone = "good" | "bad" | "open" | "plain";

export type EvidenceRow = { key: string; title: string; detail?: ReactNode; tone?: EvidenceTone };

const DOT: Record<EvidenceTone, string> = {
  good: "bg-seagrass",
  bad: "bg-watermelon",
  open: "bg-amber-400",
  plain: "bg-dark-slate/30",
};

export default function GateEvidence({ heading, intro, rows, empty, footer }: { heading: string; intro?: string; rows: EvidenceRow[]; empty: string; footer?: ReactNode }) {
  return (
    <section className="rounded-xl border border-muted-teal/30 bg-white px-4 py-3" aria-label={heading}>
      <p className="text-sm font-semibold text-dark-slate">{heading}</p>
      {intro && <p className="mt-0.5 text-xs text-dark-slate/60">{intro}</p>}
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-dark-slate/60">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.key} className="flex items-start gap-2 text-sm">
              <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[r.tone ?? "plain"]}`} />
              <span className="min-w-0">
                <span className="block text-dark-slate/85">{r.title}</span>
                {r.detail && <span className="block text-xs text-dark-slate/60">{r.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {footer && <div className="mt-2 text-xs text-dark-slate/60">{footer}</div>}
    </section>
  );
}
