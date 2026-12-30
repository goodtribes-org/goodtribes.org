import { isTeamOnlyField, partnerLinksFor, testsFor, voiceFor, type PartnerLink } from "@/lib/outsideTeam";

const link = (over: Partial<PartnerLink>): PartnerLink => ({ id: "1", label: "Rektor Hemlig", state: "confirmed", date: "1 jan", confirmerName: "Eva Hemlig", confirmerOrg: "Hemliga skolan", comment: "Hemligt", showOrgPublicly: false, ...over });

it("names of testers stay in the team", () => {
  const tests = [{ id: "1", who: "Lisa Hemlig", happened: "Hemligt", signal: "PAID" }];
  expect(testsFor(true, tests)).toBe(tests);
  expect(testsFor(false, tests)).toEqual([{ id: "1", who: null, happened: null, signal: "PAID" }]);
});

it("a partner is named outside the team only by an organisation that said yes", () => {
  expect(partnerLinksFor(true, [link({})])).toEqual([link({})]);
  expect(JSON.stringify(partnerLinksFor(false, [link({}), link({ state: "waiting" })]))).not.toMatch(/Hemlig/);
  expect(partnerLinksFor(false, [link({ state: "waiting" }), link({ showOrgPublicly: true })])).toEqual([expect.objectContaining({ label: null, confirmerName: null, comment: null, confirmerOrg: "Hemliga skolan" })]);
});

it("a participant's words leave the team only with consent, and nobody outside proposes them", () => {
  const f = { voiceQuote: "Hemligt", voiceWho: "Lisa", voiceConsent: false };
  expect(voiceFor(false, f)).toEqual({ quote: null, who: null, consent: false });
  expect(voiceFor(true, f).quote).toBe("Hemligt");
  expect(voiceFor(false, { ...f, voiceConsent: true })).toEqual({ quote: "Hemligt", who: "Lisa", consent: true });
  expect(["impactFollowup.voiceQuote", "impactFollowup.voiceWho", "impactFollowup.story"].map(isTeamOnlyField)).toEqual([true, true, false]);
});
