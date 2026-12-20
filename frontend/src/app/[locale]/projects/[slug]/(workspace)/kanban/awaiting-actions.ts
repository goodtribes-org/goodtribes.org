"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import {
  getAwaitingView,
  linkCandidates,
  linkCardAwaitingDecision,
  markCardAwaitingDecision,
  clearCardAwaitingDecision,
  type AwaitingResult,
  type AwaitingView,
  type LinkCandidate,
} from "@/lib/cardAwaiting";
import type { AwaitingLinkKind } from "@/lib/cardAwaitingRules";

// "Väntar på beslut" on a card (#845).
function refresh(projectSlug: string) {
  revalidatePath(`/projects/${projectSlug}/tasks`);
  revalidatePath(`/my-goodtribes`);
}

export async function loadCardAwaiting(cardId: string): Promise<AwaitingView | null> {
  const session = await auth();
  return getAwaitingView(cardId, session?.user?.id ?? null);
}

/** waitSince: the wait the panel showed; a stale panel gets "changed". */
export async function setCardAwaiting(
  projectSlug: string,
  cardId: string,
  waiting: boolean,
  note?: string,
  waitSince?: string | null,
  expect?: { kind: AwaitingLinkKind; id: string } | null,
): Promise<AwaitingResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "not_allowed" };
  const res = waiting ? await markCardAwaitingDecision(cardId, session.user.id, note ?? null, waitSince, expect) : await clearCardAwaitingDecision(cardId, session.user.id, waitSince, expect);
  refresh(projectSlug);
  return res;
}

export async function linkCardAwaiting(
  projectSlug: string,
  cardId: string,
  target: { kind: AwaitingLinkKind; id: string } | null,
  waitSince: string | null,
  expect: { kind: AwaitingLinkKind; id: string } | null,
): Promise<AwaitingResult> {
  const session = await auth();
  if (!session?.user?.id) return { error: "not_allowed" };
  const res = await linkCardAwaitingDecision(cardId, session.user.id, target, { waitSince, expect });
  refresh(projectSlug);
  return res;
}

export async function loadLinkCandidates(cardId: string): Promise<LinkCandidate[]> {
  const session = await auth();
  if (!session?.user?.id) return [];
  return linkCandidates(cardId, session.user.id);
}
