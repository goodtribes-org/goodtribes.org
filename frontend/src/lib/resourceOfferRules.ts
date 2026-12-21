// L6 (#882): what an organisation's offer has become, as plain numbers.
// Pure, so the rules are tested apart from the database.
//
// - Offered, received and passed on are three different things and are
//   never folded into one figure, and none of them is an impact claim.
// - An unknown quantity is shown as unknown. It is never counted as 0 and
//   never added to the known ones.
// - The organisation's confirmation ("Stämmer") is about a step the project
//   recorded. It never changes the quantity and is never added to it.

export type DeliveryKind = "RECEIVED" | "DISTRIBUTED";

export type StepTotal = {
  /** The sum of the steps whose quantity is known. */
  known: number;
  /** How many steps have a quantity (so 0 + unknown reads "0 and unknown"). */
  knownSteps: number;
  /** How many steps have no quantity. */
  unknown: number;
  /** Whether anything was recorded at all. */
  any: boolean;
};

export type OfferChain = {
  offered: number | null;
  received: StepTotal;
  distributed: StepTotal;
};

function total(steps: { quantity: number | null }[]): StepTotal {
  let known = 0;
  let unknown = 0;
  for (const s of steps) {
    if (s.quantity === null) unknown += 1;
    else known += s.quantity;
  }
  return { known, knownSteps: steps.length - unknown, unknown, any: steps.length > 0 };
}

export function offerChain(offered: number | null, deliveries: { kind: DeliveryKind; quantity: number | null }[]): OfferChain {
  return {
    offered,
    received: total(deliveries.filter((d) => d.kind === "RECEIVED")),
    distributed: total(deliveries.filter((d) => d.kind === "DISTRIBUTED")),
  };
}

export const MAX_RESOURCE_QUANTITY = 1_000_000;
export const MAX_DELIVERY_NOTE = 300;

/** A quantity from a form: a whole number from 0 up, or null when left out. "bad" when it's neither. */
export function parseQuantity(raw: string | number | null | undefined): number | null | "bad" {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  if (!/^\d+$/.test(s)) return "bad";
  const n = Number(s);
  return n <= MAX_RESOURCE_QUANTITY ? n : "bad";
}

/**
 * What the representative may see of the project behind an offer: the name
 * and the public page only while the project is public, never its
 * workspace. A draft, hidden or removed project is only "a project".
 */
export function publicProjectLink(p: { slug: string; title: string; publishedAt: Date | null; hiddenAt: Date | null; removedAt: Date | null }): { slug: string; title: string } | null {
  return p.publishedAt && !p.hiddenAt && !p.removedAt ? { slug: p.slug, title: p.title } : null;
}
