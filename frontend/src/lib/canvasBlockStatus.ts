import { methodStatus, type MethodStatus, type StatusInput } from "@/lib/fieldTestRules";

// A canvas box's method status at a glance, drawn as its border colour
// (Blueprint "Statusregler"): Ingen (no marking), Utkast (grey), Antagande
// (blue), Testat (green) and Valt (neutral). The rule itself lives in
// lib/fieldTestRules.ts; the colour is never the only signal, the badge
// says the same in words.
export type CanvasBlockStatus = MethodStatus;

export function canvasBlockStatus(value: string | null | undefined, info: StatusInput | null | undefined): CanvasBlockStatus {
  return methodStatus(value, info);
}

export const CANVAS_BLOCK_BORDER: Record<CanvasBlockStatus, string> = {
  empty: "border-[#D9DDE1]",
  draft: "border-[#9AA1A8]",
  assumption: "border-[#4A72B0]",
  tested: "border-[#5E9070]",
  chosen: "border-[#7C8A86]",
};

// The soft shadow every canvas box has (Lean Canvas, value proposition,
// impact model), so the boxes read as cards without loud borders.
export const CANVAS_BLOCK_SHADOW = "shadow-[0_1px_2px_rgba(16,24,40,0.06),0_2px_6px_rgba(16,24,40,0.06)]";
