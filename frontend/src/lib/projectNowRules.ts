import type { FirstTaskTime } from "@prisma/client";

// "Det jag kan göra nu" (#1073): the one line on a project's first page that
// differs from person to person. Pure, so the order can be read and tested.
type Card = { id: string; title: string };
export type NowFacts = {
  /** Handed in by someone else, for a lead to answer. */
  review: (Card & { by: string | null }) | null;
  /** The rest of what waits for a lead. */
  waiting: number;
  /** My own card: started before only taken. */
  mine: Card | null;
  handedIn: Card | null;
  free: (Card & { time: FirstTaskTime | null }) | null;
  /** The team's next step, for those in it. */
  next: { label: string; href: string } | null;
};
export type Now =
  | { kind: "review"; card: Card; by: string | null }
  | { kind: "waiting"; count: number }
  | { kind: "mine" | "handedIn"; card: Card }
  | { kind: "free"; card: Card; time: FirstTaskTime | null }
  | { kind: "next"; label: string; href: string }
  | { kind: "ask" };

export function pickNow(f: NowFacts): Now {
  // Someone who waits for my answer comes before my own work.
  if (f.review) return { kind: "review", card: f.review, by: f.review.by };
  if (f.waiting > 0) return { kind: "waiting", count: f.waiting };
  if (f.mine) return { kind: "mine", card: f.mine };
  if (f.handedIn) return { kind: "handedIn", card: f.handedIn };
  if (f.next) return { kind: "next", ...f.next };
  if (f.free) return { kind: "free", card: f.free, time: f.free.time };
  return { kind: "ask" };
}
