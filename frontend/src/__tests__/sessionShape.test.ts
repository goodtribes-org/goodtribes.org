import { publicSession } from "@/lib/sessionShape";

// The session sent to the browser holds only what the app uses: never the
// login key (sessionToken) or the rest of the user row.
describe("publicSession", () => {
  const row = {
    id: "sess1",
    sessionToken: "secret-token",
    userId: "u1",
    expires: new Date("2027-01-21T00:00:00Z"),
  };
  const user = {
    id: "u1",
    name: "Linda",
    email: "linda@example.org",
    image: null,
    onboardingDone: true,
    siteRole: "USER" as const,
    acceptedParticipantAgreementAt: new Date(),
    acceptedCodeOfConductAt: null,
    bio: "privat",
    emailVerified: new Date(),
    suspendedAt: null,
  };

  it("leaves out the session row and the rest of the user", () => {
    const s = publicSession(row, user);
    const json = JSON.stringify(s);
    expect(json).not.toContain("secret-token");
    expect(json).not.toContain("sessionToken");
    expect(json).not.toContain("privat");
    expect(Object.keys(s).sort()).toEqual(["expires", "user"]);
    expect(Object.keys(s.user).sort()).toEqual(["email", "id", "image", "name", "needsAgreementConsent", "onboardingDone", "siteRole"]);
  });

  it("keeps what the app reads", () => {
    const s = publicSession(row, user);
    expect(s).toEqual({
      expires: "2027-01-21T00:00:00.000Z",
      user: { id: "u1", name: "Linda", email: "linda@example.org", image: null, onboardingDone: true, siteRole: "USER", needsAgreementConsent: true },
    });
  });
});
