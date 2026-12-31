"use client";

import PendingMarker from "@/components/PendingMarker";
import type { PendingCount } from "@/lib/pendingWorkRules";
import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import FieldProvenanceBadge from "@/components/ai/FieldProvenanceBadge";
import AiSuggestionBox from "@/components/ai/AiSuggestionBox";
import BlockIterateMenu from "@/components/ai/BlockIterateMenu";
import ChangeImpactHint from "@/components/ai/ChangeImpactHint";
import { markAiSuggestionPartlyUsed } from "@/lib/actions/aiSuggestions";
import type { ProvenanceInfo } from "@/lib/fieldProvenance";
import { CANVAS_BLOCK_BORDER, CANVAS_BLOCK_SHADOW, canvasBlockStatus } from "@/lib/canvasBlockStatus";
import { updateLeanCanvasBlock } from "./actions";
import type { LeanCanvasField } from "./fields";
import InlineBlockText from "@/components/canvas/InlineBlockText";
import ProposeChange from "@/components/ProposeChange";
import { Link } from "@/i18n/navigation";

interface Props {
  projectSlug: string;
  field: LeanCanvasField;
  area: string;
  label: string;
  hint: string;
  value: string | null;
  canEdit: boolean;
  // Logged in but not a lead (#290): may propose a new text instead.
  canPropose?: boolean;
  // Present only when provenance marking is enabled (ai-project-start flag);
  // undefined hides the vet/antar badge entirely. null = no row for this field.
  provenance?: ProvenanceInfo | null;
  // A pending AI suggestion for this field (shown next to it, never written).
  suggestion?: { id: string; content: string };
  // Proposed changes waiting for this block (#290/#592), opened on /changes.
  pendingRevision?: PendingCount;
  proposalsHere?: boolean;
}

export default function LeanCanvasBlock({ projectSlug, field, area, label, hint, value, canEdit, canPropose, provenance, suggestion, pendingRevision, proposalsHere }: Props) {
  const t = useTranslations("LeanCanvasBlock");
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  // "Använd delar": the editor opens with the suggestion to adapt; saving
  // then closes the suggestion and marks the field as an edited AI draft.
  const [draftFromSuggestion, setDraftFromSuggestion] = useState<string | null>(null);
  // Mirrors the badge so the border colour follows a change at once, not
  // only after the server round-trip.
  const serverStatus = canvasBlockStatus(value, provenance);
  const [status, setStatus] = useState(serverStatus);
  useEffect(() => setStatus(serverStatus), [serverStatus]);
  // Konsekvenskontroll: after a save that actually changed the text, hint
  // which other fields build on this one (lib/fieldDependencies.ts).
  const [changed, setChanged] = useState(false);
  const [ask, setAsk] = useState(false);

  function handleSave(formData: FormData) {
    return new Promise<{ newer?: string } | undefined>((resolve) => startTransition(async () => {
      try {
        const changedText = String(formData.get("value") ?? "").trim() !== (value ?? "").trim();
        const res = await updateLeanCanvasBlock(projectSlug, field, formData);
        // Someone else changed it meanwhile: the box shows both and stays open.
        if (res?.newer !== undefined) return resolve(res);
        setAsk(!!res?.askRethink);
        setChanged(changedText);
        if (draftFromSuggestion !== null && suggestion) await markAiSuggestionPartlyUsed(suggestion.id);
        setDraftFromSuggestion(null);
        setEditing(false);
        resolve(undefined);
      } catch (e) { resolve(undefined); throw e; }
    }));
  }

  return (
    <div
      data-area={area}
      data-status={status}
      className={`border-2 ${CANVAS_BLOCK_BORDER[status]} ${CANVAS_BLOCK_SHADOW} rounded-lg bg-white p-3 flex flex-col min-h-[150px] transition-colors`}
    >
      <div className="mb-1 flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1 basis-32">
          {/* Vet/Antar right after the heading; who wrote it (AI-utkast)
              isn't shown on the canvas — the border colour and the badge
              already say what matters here: known, assumed or empty. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-xs font-bold text-dark-slate uppercase tracking-wide">{label}</h3>
            {provenance !== undefined && (
              <FieldProvenanceBadge
                projectSlug={projectSlug}
                entity="leanCanvas"
                field={field}
                info={provenance ?? undefined}
                value={value}
                canEdit={canEdit}
                onStatusChange={setStatus}
              />
            )}
          </div>
          <p className="text-[11px] text-dark-slate/65 leading-snug mt-0.5">{hint}</p>
        </div>
        {pendingRevision && <PendingMarker slug={projectSlug} pending={pendingRevision} small proposalsHere={proposalsHere} />}
      </div>

      <InlineBlockText
        value={value}
        draft={draftFromSuggestion}
        hint={hint}
        canEdit={canEdit}
        editing={editing}
        pending={pending}
        rows={5}
        emptyLabel={canEdit ? t("emptyEditable") : t("emptyReadOnly")}
        onStart={() => setEditing(true)}
        onCancel={() => {
          setDraftFromSuggestion(null);
          setEditing(false);
        }}
        onSave={handleSave}
      />
      {canPropose && !canEdit && <ProposeChange slug={projectSlug} fields={[{ field: `leanCanvas.${field}`, label, current: value }]} />}
      {!editing && <BlockIterateMenu projectSlug={projectSlug} entity="leanCanvas" field={field} hasContent={!!value?.trim()} />}
      {ask && !editing && (
        <div role="status" className="mt-3 rounded-xl bg-[#FFF1D6] p-3 text-dark-slate">
          <p className="m-0 text-[16px] font-bold">{t("askRethink")}</p>
          <p className="m-0 mt-1 text-[14px] leading-snug">{t("askRethinkWhy")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link href={`/projects/${projectSlug}/tankt-om?ruta=leanCanvas.${field}`} className="inline-flex min-h-11 items-center rounded-full bg-[#D14F00] px-4 text-[15px] font-bold text-white hover:bg-[#B84500]">{t("askRethinkYes")}</Link>
            <button type="button" onClick={() => setAsk(false)} className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[15px] font-semibold ring-1 ring-dark-slate/25">{t("askRethinkNo")}</button>
          </div>
        </div>
      )}
      {changed && !ask && !editing && <ChangeImpactHint projectSlug={projectSlug} fieldKey={`leanCanvas.${field}`} onClose={() => setChanged(false)} />}
      {suggestion && !editing && (
        <AiSuggestionBox
          suggestion={suggestion}
          canEdit={canEdit}
          onUseParts={() => {
            setDraftFromSuggestion(value ? `${value}\n\n${suggestion.content}` : suggestion.content);
            setEditing(true);
          }}
        />
      )}
    </div>
  );
}
