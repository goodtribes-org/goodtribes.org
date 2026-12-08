import { checkTransfer } from "@/lib/stewardshipRules";

const base = { viewerIsLead: true, viewerIsAdmin: false, recipientIsMember: true, recipientAskedToTakeOver: false, recipientIsOwner: false, reason: null };

describe("checkTransfer", () => {
  it("lets a lead pass the project to a member or someone who asked to take over", () => {
    expect(checkTransfer(base)).toEqual({ ok: true, byAdmin: false });
    expect(checkTransfer({ ...base, recipientIsMember: false, recipientAskedToTakeOver: true })).toEqual({ ok: true, byAdmin: false });
  });
  it("stops a lead passing it to a stranger", () => {
    expect(checkTransfer({ ...base, recipientIsMember: false })).toEqual({ ok: false, error: "not_member" });
  });
  it("lets a site admin pick anyone, with a reason", () => {
    const admin = { ...base, viewerIsLead: false, viewerIsAdmin: true, recipientIsMember: false };
    expect(checkTransfer(admin)).toEqual({ ok: false, error: "reason_required" });
    expect(checkTransfer({ ...admin, reason: "Ägaren har lämnat" })).toEqual({ ok: true, byAdmin: true });
  });
  it("refuses everyone else and a no-op transfer", () => {
    expect(checkTransfer({ ...base, viewerIsLead: false })).toEqual({ ok: false, error: "not_allowed" });
    expect(checkTransfer({ ...base, recipientIsOwner: true })).toEqual({ ok: false, error: "same_owner" });
  });
});
