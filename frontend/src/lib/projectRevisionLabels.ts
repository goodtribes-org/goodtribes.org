import { getTranslations } from "next-intl/server";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { parseProposableField } from "@/lib/proposableFields";

// The human name of a proposable field (#290, #594), e.g. "Sammanfattning",
// a canvas block's name, or "Lanseringsplan · Målgrupp" for the other
// documents.
export async function revisionFieldLabels(locale: string): Promise<(field: string) => string> {
  const [t, tDoc, canvas] = await Promise.all([
    getTranslations({ locale, namespace: "ProjectRevisions" }),
    getTranslations({ locale, namespace: "ProposableFields" }),
    getCanvasFieldLabels(locale),
  ]);
  return (field) => {
    const target = parseProposableField(field);
    if (!target) return field;
    if (target.entity === "project") return t(`field.${target.key}`);
    if (target.entity === "leanCanvas") return canvas[field] ?? field;
    const doc = tDoc(`document.${target.entity}` as Parameters<typeof tDoc>[0]);
    const name = canvas[field] ?? (tDoc.has(`field.${target.entity}.${target.key}` as Parameters<typeof tDoc>[0]) ? tDoc(`field.${target.entity}.${target.key}` as Parameters<typeof tDoc>[0]) : target.key);
    return `${doc} · ${name}`;
  };
}
