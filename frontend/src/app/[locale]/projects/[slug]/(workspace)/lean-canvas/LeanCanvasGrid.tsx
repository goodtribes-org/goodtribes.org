"use client";

import type { PendingCount } from "@/lib/pendingWorkRules";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { useThreeColumns } from "@/components/workspace/WorkspaceMode";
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
  // The proposals can be read beside the canvas (#1073), so the marker opens them there.
  proposalsHere?: boolean;
  // The Dröm phase's canvas step in the three-column workspace (#840, Codex's
  // page table): one block at a time in the middle, chosen in the whole
  // canvas in the right column (?ruta=<field>), Syfte when none is chosen.
  singleInThreeColumns?: boolean;
  // The phase's step names, for "Tillbaka till …" when a block was opened
  // from another step (?fran=<step>).
  stepLabels?: Record<string, string>;
}

export default function LeanCanvasGrid({ projectSlug, canvas, canEdit, canPropose, provenance, suggestions, pendingRevisions, proposalsHere, singleInThreeColumns, stepLabels }: Props) {
  const tField = useTranslations("LeanCanvasHistory");
  const tHint = useTranslations("LeanCanvasFields");
  const tSingle = useTranslations("DreamCanvasAside");
  const threeColumns = useThreeColumns();
  const params = useSearchParams();
  const block = (b: (typeof LEAN_CANVAS_BLOCKS)[number]) => (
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
      proposalsHere={proposalsHere}
    />
  );
  if (singleInThreeColumns && threeColumns) {
    const chosen = LEAN_CANVAS_BLOCKS.find((b) => b.field === params.get("ruta")) ?? LEAN_CANVAS_BLOCKS[0];
    const from = params.get("fran");
    const back = from && stepLabels?.[from] ? { href: `/projects/${projectSlug}/ide?step=${from}`, label: stepLabels[from] } : null;
    return (
      <div className="flex flex-col gap-3">
        {back && (
          <Link href={back.href} className="self-start text-sm font-semibold text-seagrass hover:underline">
            ← {tSingle("backTo", { step: back.label })}
          </Link>
        )}
        <p className="m-0 text-sm text-dark-slate/60">{tSingle("singleHint")}</p>
        {/* key: a new block starts fresh, so an open editor never carries over. */}
        <div key={chosen.field} className="[&>*]:min-h-[14rem]">{block(chosen)}</div>
        <CanvasStatusLegend />
      </div>
    );
  }
  return (
    <>
      <style>{LEAN_CANVAS_GRID_CSS}</style>

      <div className="leancanvas-grid">
        {LEAN_CANVAS_BLOCKS.map(block)}
      </div>
      <CanvasStatusLegend />
    </>
  );
}
