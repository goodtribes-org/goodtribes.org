import { anotherLeadMustApprove } from "../lib/assistantApprovalRules";

describe("anotherLeadMustApprove (#710)", () => {
  const agents = new Set(["agent-pl", "ai"]);
  it("lets a founder who leads alone approve their own assistant's card", () => {
    expect(anotherLeadMustApprove([], agents)).toBe(false);
  });
  it("doesn't count agents as another lead", () => {
    expect(anotherLeadMustApprove(["agent-pl", "ai"], agents)).toBe(false);
  });
  it("needs another lead when there is one", () => {
    expect(anotherLeadMustApprove(["u-2"], agents)).toBe(true);
    expect(anotherLeadMustApprove(["agent-pl", "u-2"], agents)).toBe(true);
  });
});
