import { GITHUB_WORK_TOKENS, isAiAssisted, issueAsWork, parseRepo, pullAsWork, workPayouts, type RawIssue, type RawPull } from "../lib/githubWorkRules";

const claude = { commits: { nodes: [{ commit: { message: "Fix\n\nCo-Authored-By: Claude Opus <noreply@anthropic.com>" } }] } };
const issue = (o: Partial<RawIssue> = {}): RawIssue => ({ number: 1, title: "T", url: "u", state: "CLOSED", stateReason: "COMPLETED", closedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", assignees: { nodes: [] }, closedByPullRequestsReferences: { nodes: [] }, ...o });
const pull = (o: Partial<RawPull> = {}): RawPull => ({ number: 2, title: "P", url: "u", mergedAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", author: { __typename: "User", login: "anna" }, closingIssuesReferences: { totalCount: 0 }, ...o });

describe("what counts as finished work (#927)", () => {
  it("a completed issue, credited to whoever wrote the merged PR", () => {
    const w = issueAsWork(issue({ assignees: { nodes: [{ login: "bo" }] }, closedByPullRequestsReferences: { nodes: [{ merged: true, author: { __typename: "User", login: "anna" }, ...claude }, { merged: false, author: { __typename: "User", login: "cia" } }] } }));
    expect(w).toMatchObject({ workers: ["anna"], aiAssisted: true });
  });
  it("without a PR it's the assignees', and without them nobody's", () => {
    expect(issueAsWork(issue({ assignees: { nodes: [{ login: "bo" }] } }))?.workers).toEqual(["bo"]);
    expect(issueAsWork(issue())?.workers).toEqual([]);
  });
  it("not an open issue, nor one closed as not planned", () => {
    expect(issueAsWork(issue({ state: "OPEN", closedAt: null, stateReason: null }))).toBeNull();
    expect(issueAsWork(issue({ stateReason: "NOT_PLANNED" }))).toBeNull();
  });
  it("a merged PR of its own, but not one that closes an issue, nor a bot's", () => {
    expect(pullAsWork(pull())).toMatchObject({ workers: ["anna"], aiAssisted: false });
    expect(pullAsWork(pull({ closingIssuesReferences: { totalCount: 1 } }))).toBeNull();
    expect(pullAsWork(pull({ author: { __typename: "Bot", login: "dependabot" } }))).toBeNull();
    expect(pullAsWork(pull({ mergedAt: null }))).toBeNull();
  });
  it("AI is read from the commit trailer or the PR's own line, not from a mention", () => {
    expect(isAiAssisted(claude)).toBe(true);
    expect(isAiAssisted({ body: "🤖 Generated with [Claude Code](https://claude.com/claude-code)" })).toBe(true);
    expect(isAiAssisted({ body: "Byt modell till Claude", commits: { nodes: [{ commit: { message: "Uppdatera Claude-klienten" } }] } })).toBe(false);
  });
});

describe("what it pays", () => {
  const payees = { anna: "u1", bo: "u2" };
  it("everything to the person, however the work was done", () => {
    const withAi = issueAsWork(issue({ closedByPullRequestsReferences: { nodes: [{ merged: true, author: { __typename: "User", login: "anna" }, ...claude }] } }))!;
    expect(withAi.aiAssisted).toBe(true);
    expect(workPayouts(withAi, payees)).toEqual([{ userId: "u1", tokens: GITHUB_WORK_TOKENS }]);
    expect(workPayouts({ workers: ["anna"] }, payees)).toEqual([{ userId: "u1", tokens: GITHUB_WORK_TOKENS }]);
  });
  it("several people share, and the sum is always one card's worth", () => {
    expect(workPayouts({ workers: ["anna", "bo"] }, payees)).toEqual([{ userId: "u1", tokens: 10 }, { userId: "u2", tokens: 10 }]);
  });
  it("two accounts of the same person are one payout", () => {
    expect(workPayouts({ workers: ["anna", "anna2"] }, { ...payees, anna2: "u1" })).toEqual([{ userId: "u1", tokens: 20 }]);
  });
  it("waits whole while someone isn't connected", () => {
    expect(workPayouts({ workers: ["anna", "okand"] }, payees)).toBeNull();
    expect(workPayouts({ workers: [] }, payees)).toBeNull();
  });
});

it("parseRepo takes a name or a link, nothing else", () => {
  expect(parseRepo(" https://github.com/goodtribes-org/goodtribes.org/ ")).toBe("goodtribes-org/goodtribes.org");
  expect(parseRepo("a/b/c")).toBeNull();
  expect(parseRepo("bara-namn")).toBeNull();
});
