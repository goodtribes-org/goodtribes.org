import { sameShownText, shouldAskDreamConfirm } from "../lib/dreamConfirm";

const base = { phase: "IDEA" as const, purpose: "Fler barn odlar på skolgården", status: "ANTAR" as const, teamSize: 1, canEdit: true };

describe("shouldAskDreamConfirm (#766)", () => {
  it("asks a founder alone in the Dröm phase about an unconfirmed Syfte", () => {
    expect(shouldAskDreamConfirm(base)).toBe(true);
    expect(shouldAskDreamConfirm({ ...base, status: null })).toBe(true);
    expect(shouldAskDreamConfirm({ ...base, phase: "SPRINT" })).toBe(true);
  });
  it("doesn't ask once it's confirmed (Antagande, bekräftat) or known", () => {
    expect(shouldAskDreamConfirm({ ...base, confirmed: true })).toBe(false);
    expect(shouldAskDreamConfirm({ ...base, status: "VET" })).toBe(false);
  });
  it("doesn't ask a team, someone who can't edit, or about an empty box", () => {
    expect(shouldAskDreamConfirm({ ...base, teamSize: 2 })).toBe(false);
    expect(shouldAskDreamConfirm({ ...base, canEdit: false })).toBe(false);
    expect(shouldAskDreamConfirm({ ...base, purpose: "  " })).toBe(false);
  });
  it("doesn't ask after the Dröm phase", () => {
    expect(shouldAskDreamConfirm({ ...base, phase: "PILOT" })).toBe(false);
  });
});


describe("sameShownText (#767)", () => {
  it("confirms only the version that was shown", () => {
    expect(sameShownText("Fler barn odlar.", " Fler barn odlar. ")).toBe(true);
    expect(sameShownText("Fler barn odlar på skolgården.", "Fler barn odlar.")).toBe(false);
    expect(sameShownText(null, "Fler barn odlar.")).toBe(false);
    expect(sameShownText("", "")).toBe(false);
  });
});
