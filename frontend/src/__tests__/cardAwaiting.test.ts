import { readFileSync } from "fs";
import { join } from "path";
import {
  awaitingState,
  clearFields,
  hasAnswer,
  linkColumns,
  linkFields,
  markFields,
  waitingRoleFor,
  type AwaitingLink,
} from "@/lib/cardAwaitingRules";
import { buildWaiting } from "@/lib/waitingOnMeRules";

// "Väntar på beslut" (#845), the cases Codex asked to be tried (2c658580,
// c16710dc): a linked decision, a later objection, a vote, a decision for two
// cards, someone from outside and a link that vanished.

const now = new Date("2026-12-20T20:00:00Z");
const waiting = { awaitingDecisionAt: now, awaitingLinkedAt: null };
const linked = { awaitingDecisionAt: now, awaitingLinkedAt: now };

const decision = (over: Partial<Extract<AwaitingLink, { kind: "decision" | "gate" }>> = {}): AwaitingLink => ({
  kind: "decision",
  id: "d1",
  title: "Resor till skolorna",
  openQuestions: 0,
  openObjections: 0,
  poll: null,
  href: "/projects/p/tidslinje?beslut=d1",
  ...over,
});

describe("awaitingState", () => {
  it("is none when the card isn't waiting", () => {
    expect(awaitingState({ awaitingDecisionAt: null, awaitingLinkedAt: null }, null).state).toBe("none");
  });

  it("waits for material when nothing was linked during this wait", () => {
    expect(awaitingState(waiting, null).state).toBe("waiting");
  });

  it("says the link is gone only when one was set during this wait", () => {
    expect(awaitingState(linked, null).state).toBe("link_gone");
  });

  it("has an answer once a decision is linked (Ali and Sara)", () => {
    const st = awaitingState(linked, decision());
    expect(st.state).toBe("answered");
    expect(hasAnswer(st)).toBe(true);
  });

  it("reports a later objection or question, never a rejection", () => {
    const st = awaitingState(linked, decision({ openObjections: 1, openQuestions: 2 }));
    expect(st).toMatchObject({ state: "answered", objection: true, openQuestion: true });
  });

  it("is not answered while the decision's vote is open", () => {
    const st = awaitingState(linked, decision({ poll: { id: "p1", status: "open" } }));
    expect(st.state).toBe("vote_open");
    expect(hasAnswer(st)).toBe(false);
  });

  it("is answered, with the vote closed, once that vote has closed", () => {
    expect(awaitingState(linked, decision({ poll: { id: "p1", status: "closed" } }))).toMatchObject({ state: "answered", voteClosed: true });
  });

  it("treats a linked poll the same way, and a gate decision like a decision", () => {
    const poll: AwaitingLink = { kind: "poll", id: "p", title: "Resor?", status: "open", href: "" };
    expect(awaitingState(linked, poll).state).toBe("vote_open");
    expect(awaitingState(linked, { ...poll, status: "closed" }).state).toBe("answered");
    expect(awaitingState(linked, decision({ kind: "gate", openObjections: 1 }))).toMatchObject({ state: "answered", objection: true });
  });

  it("gives two cards linked to the same decision the same state", () => {
    const d = decision();
    expect(awaitingState(linked, d)).toEqual(awaitingState({ ...linked }, d));
  });
});

describe("waitingRoleFor", () => {
  const sara = { userId: "sara", isLead: true };
  const ali = { userId: "ali", isLead: false };

  it("shows a lead the question until there is an answer", () => {
    expect(waitingRoleFor(awaitingState(waiting, null), sara, "ali")).toBe("lead");
    expect(waitingRoleFor(awaitingState(linked, null), sara, "ali")).toBe("lead");
    expect(waitingRoleFor(awaitingState(linked, decision({ poll: { id: "p", status: "open" } })), sara, "ali")).toBe("lead");
    expect(waitingRoleFor(awaitingState(linked, decision()), sara, "ali")).toBeNull();
  });

  it("shows the one who asked 'Svar finns' only once there is an answer", () => {
    expect(waitingRoleFor(awaitingState(waiting, null), ali, "ali")).toBeNull();
    expect(waitingRoleFor(awaitingState(linked, decision({ poll: { id: "p", status: "open" } })), ali, "ali")).toBeNull();
    expect(waitingRoleFor(awaitingState(linked, decision()), ali, "ali")).toBe("marker");
  });

  it("never asks a lead about their own question", () => {
    expect(waitingRoleFor(awaitingState(waiting, null), sara, "sara")).toBeNull();
  });

  it("shows nothing for a card that isn't waiting", () => {
    expect(waitingRoleFor(awaitingState({ awaitingDecisionAt: null, awaitingLinkedAt: null }, null), sara, null)).toBeNull();
  });
});

describe("fields", () => {
  it("keeps at most one link, as the CHECK requires", () => {
    expect(linkColumns({ kind: "gate", id: "g" })).toEqual({ awaitingDecisionId: null, awaitingGateDecisionId: "g", awaitingPollId: null });
    expect(linkColumns(null)).toEqual({ awaitingDecisionId: null, awaitingGateDecisionId: null, awaitingPollId: null });
  });

  it("starts a new wait without any earlier link or 'was set' mark", () => {
    const f = markFields({ awaitingDecisionAt: null, awaitingLinkedAt: null, awaitingDecisionNote: null }, "ali", "  Får vi resa?  ", now);
    expect(f).toMatchObject({ awaitingDecisionAt: now, awaitingDecisionById: "ali", awaitingDecisionNote: "Får vi resa?", awaitingLinkedAt: null, awaitingDecisionId: null });
    // A new wait after a link vanished: "Väntar på underlag", not "Kopplingen finns inte längre".
    expect(awaitingState(f as never, null).state).toBe("waiting");
  });

  it("rewording an ongoing wait keeps its link", () => {
    const card = { ...linked, awaitingDecisionNote: "Får vi resa?" };
    // The words and the wait's time change; the link fields aren't touched.
    expect(markFields(card, "ali", "Får vi resa med tåg?", now)).toEqual({ awaitingDecisionNote: "Får vi resa med tåg?", awaitingDecisionAt: now });
    expect(markFields(card, "ali", "Får vi resa?", now)).toEqual({});
  });

  it("a link removed by hand is not 'gone'", () => {
    expect(linkFields(null, now)).toMatchObject({ awaitingLinkedAt: null });
    expect(linkFields({ kind: "decision", id: "d" }, now)).toMatchObject({ awaitingDecisionId: "d", awaitingLinkedAt: now });
  });

  it("clearing ends the wait for everyone", () => {
    expect(Object.values(clearFields()).every((v) => v === null)).toBe(true);
  });
});

describe("the marker changes nothing else", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const rules = readFileSync(join(__dirname, "../lib/cardAwaitingRules.ts"), "utf8");

  it("never touches column, tokens, money or decisions", () => {
    for (const s of [src, rules]) {
      expect(s).not.toMatch(/column:\s*["']/);
      expect(s).not.toMatch(/awardTokens|mintCardCompletion|moveKanbanCard|tokenLedger|gtLedger/i);
      expect(s).not.toMatch(/projectDecision\.(create|update|delete)|phaseGateDecision\.(create|update|delete)|poll\.(create|update|delete)|pollVote/);
    }
  });

  it("only writes awaiting* columns on the card", () => {
    const keys = [clearFields(), linkFields({ kind: "poll", id: "p" }, now), markFields({ awaitingDecisionAt: null, awaitingLinkedAt: null, awaitingDecisionNote: null }, "u", "x", now)].flatMap(Object.keys);
    expect(keys.every((k) => k.startsWith("awaiting"))).toBe(true);
  });
});

describe("Väntar på mig", () => {
  it("counts awaiting and answered as their own kinds, first after help", () => {
    const row = (kind: "awaiting" | "answered" | "review", key: string) => ({ key, kind, title: "t", project: "p", href: "/", at: now });
    const w = buildWaiting([row("review", "r"), row("answered", "a"), row("awaiting", "w")]);
    expect(w.decide.map((r) => r.kind)).toEqual(["awaiting", "answered", "review"]);
    expect(w.byKind).toMatchObject({ awaiting: 1, answered: 1 });
  });
});

describe("after Codex review of PR #846", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const actions = readFileSync(join(__dirname, "../app/[locale]/projects/[slug]/(workspace)/tidslinje/decision-actions.ts"), "utf8");
  const polls = readFileSync(join(__dirname, "../app/[locale]/projects/[slug]/(workspace)/polls/actions.ts"), "utf8");

  it("a new decision never replaces a link and never answers a newer question", () => {
    expect(actions).toMatch(/onlyIfUnlinked: true, waitSince: c\.since/);
    expect(src).toMatch(/updateMany\(\{\s*where: \{\s*id: cardId,\s*awaitingDecisionAt: since \?\? \{ not: null \}/);
    // Only cards without a link are offered in "Nytt beslut".
    expect(src).toMatch(/awaitingCardsIn[\s\S]*awaitingDecisionId: null, awaitingGateDecisionId: null, awaitingPollId: null/);
  });

  it("reports the cards it could not link", () => {
    expect(actions).toMatch(/notLinked\.push/);
  });

  it("tells the one who asked about a vote under way, and again when it closes", () => {
    expect(src).toMatch(/Omröstning pågår om/);
    expect(polls).toMatch(/announcePollClosed\(poll\.id\)/);
  });

  it("reads like the project's own pages: followers of a draft see nothing", () => {
    expect(src).toMatch(/canViewDraft\(card\.project\.id, userId\)/);
    expect(src).toMatch(/if \(!a\.canRead\) return null;/);
  });
});

describe("after Codex second review of PR #846", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const panel = readFileSync(join(__dirname, "../components/CardAwaitingDecision.tsx"), "utf8");

  it("a stale panel never touches a newer question", () => {
    // Every write from the panel says which wait it saw.
    expect(panel.match(/view\.since[,)]|, since, seen\)/g)?.length).toBe(4);
    expect(src).toMatch(/if \(!sameWait\(card, waitSince\)\) return \{ error: "changed" \};[\s\S]*if \(!sameWait\(card, waitSince\)\) return \{ error: "changed" \};/);
  });

  it("checks the recipient can still see the project before any name leaves", () => {
    expect(src.match(/recipientCanRead\(/g)?.length).toBeGreaterThanOrEqual(4);
  });
});

describe("after Codex last review of PR #846", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const panel = readFileSync(join(__dirname, "../components/CardAwaitingDecision.tsx"), "utf8");
  const view = readFileSync(join(__dirname, "../app/[locale]/projects/[slug]/(workspace)/tidslinje/TimelineView.tsx"), "utf8");

  it("a link is only replaced if it is the one the person saw", () => {
    expect(src).toMatch(/opts\.expect !== undefined \? linkColumns\(opts\.expect\)/);
    expect(panel.match(/, seen\)/g)?.length).toBe(2);
  });

  it("chooses relevant cards for Väntar på mig before any limit", () => {
    expect(src).toMatch(/awaitingDecision: \{ is: \{ poll: voteOpen \} \}/);
    expect(src).toMatch(/awaitingPoll: \{ is: \{ status: "closed"( as const)? \} \}/);
  });

  it("Nytt beslut is a real modal with labelled fields", () => {
    expect(view).toMatch(/useDialogFocus\(formRef, onClose/);
    expect(view).toMatch(/aria-modal="true"/);
    expect(view).toMatch(/t\("stepLabel"\)/);
  });
});

describe("after Codex review of PR #848", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const panel = readFileSync(join(__dirname, "../components/CardAwaitingDecision.tsx"), "utf8");
  const waiting = readFileSync(join(__dirname, "../lib/waitingOnMe.ts"), "utf8");

  it("ending the wait from a stale panel never removes a newer link", () => {
    expect(src).toMatch(/awaitingDecisionAt: card\.awaitingDecisionAt, \.\.\.\(expect !== undefined \? linkColumns\(expect\) : \{\}\)/);
    expect(panel).toMatch(/next \? undefined : view\.link \? \{ kind: view\.link\.kind, id: view\.link\.id \} : null/);
  });

  it("counts every relevant, readable card, past the rows shown", () => {
    expect(src).toMatch(/prisma\.kanbanCard\.count\(\{ where: markerWhere \}\)/);
    expect(src).toMatch(/members: \{ some: \{ userId, role: \{ not: "FOLLOWER"/);
    expect(waiting).toMatch(/\.\.\.awaiting\.totals/);
  });
});

describe("after Codex last review of PR #848", () => {
  const src = readFileSync(join(__dirname, "../lib/cardAwaiting.ts"), "utf8");
  const panel = readFileSync(join(__dirname, "../components/CardAwaitingDecision.tsx"), "utf8");
  const waiting = readFileSync(join(__dirname, "../lib/waitingOnMe.ts"), "utf8");

  it("rewording checks the link the person saw, and keeps the draft on conflict", () => {
    expect(src).toMatch(/awaitingDecisionAt: card\.awaitingDecisionAt, \.\.\.\(card\.awaitingDecisionAt && expect !== undefined \? linkColumns\(expect\) : \{\}\)/);
    expect(panel).toMatch(/view\.since, seenLink\), undefined, note\)/);
    expect(panel).toMatch(/if \(keepDraft !== undefined\) setNote\(keepDraft\)/);
  });

  it("'Visa alla' has no cap on waiting cards", () => {
    expect(waiting).toMatch(/opts\.all \? null : undefined/);
    expect(src).toMatch(/take: limit \?\? undefined/);
  });
});
