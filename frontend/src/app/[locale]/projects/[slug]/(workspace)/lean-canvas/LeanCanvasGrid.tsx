"use client";

import type { PendingCount } from "@/lib/pendingWorkRules";
import { useTranslations } from "next-intl";
import CanvasStatusLegend from "@/components/CanvasStatusLegend";
import type { ProvenanceInfo } from "@/lib/fieldProvenance";
import LeanCanvasBlock from "./LeanCanvasBlock";
import { LEAN_CANVAS_BLOCKS, LEAN_CANVAS_GRID_CSS } from "./fields";
import type { LeanCanvasField } from "./fields";

interface Props {
  projectSlug: string;
  canvas: Partial<Record<LeanCanvasField, string | null>> | null;
  canEdit: boolean;
  canPropose?: boolean;
  // Per-field provenance, passed only when vet/antar marking is enabled.
  provenance?: Record<string, ProvenanceInfo>;
  // Pending AI suggestions per field (same flag).
  suggestions?: Record<string, { id: string; content: string }>;
  // Proposed changes waiting per field (#290/#592).
  pendingRevisions?: Record<string, PendingCount>;
}

export default function LeanCanvasGrid({ projectSlug, canvas, canEdit, canPropose, provenance, suggestions, pendingRevisions }: Props) {
  const tField = useTranslations("LeanCanvasHistory");
  const tHint = useTranslations("LeanCanvasFields");
  return (
    <>
      <style>{LEAN_CANVAS_GRID_CSS}</style>

      <div className="leancanvas-grid">
        {LEAN_CANVAS_BLOCKS.map((b) => (
          <LeanCanvasBlock
            key={b.field}
            projectSlug={projectSlug}
            field={b.field}
            area={b.area}
            label={tField(`field${b.translationKey}` as Parameters<typeof tField>[0])}
            hint={tHint(`hint${b.translationKey}` as Parameters<typeof tHint>[0])}
            value={canvas ? (canvas[b.field] ?? null) : null}
            canEdit={canEdit}
            canPropose={canPropose}
            provenance={provenance ? (provenance[b.field] ?? null) : undefined}
            suggestion={suggestions?.[b.field]}
            pendingRevision={pendingRevisions?.[b.field]}
          />
        ))}
      </div>
      <CanvasStatusLegend />
    </>
  );
}
