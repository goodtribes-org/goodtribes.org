import type { SiteRole } from "@prisma/client";

// What a session says, and nothing more (security fix, 2026-12-21).
// With database sessions Auth.js hands the session callback the whole
// session row (including sessionToken, the very key in the httpOnly
// cookie) and the whole user row, and whatever the callback returns is
// sent to the browser by /api/auth/session. Returning that as it was made
// the login key and every user field readable by any script on the page.
// Only the fields the app uses go out.
export type PublicSession = {
  expires: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    onboardingDone: boolean;
    siteRole: SiteRole;
    needsAgreementConsent: boolean;
  };
};

export function publicSession(
  session: { expires: Date | string },
  user: {
    id: string;
    name?: string | null;
    email: string;
    image?: string | null;
    onboardingDone?: boolean;
    siteRole?: SiteRole;
    acceptedParticipantAgreementAt?: Date | null;
    acceptedCodeOfConductAt?: Date | null;
  },
): PublicSession {
  return {
    expires: session.expires instanceof Date ? session.expires.toISOString() : session.expires,
    user: {
      id: user.id,
      name: user.name ?? null,
      email: user.email,
      image: user.image ?? null,
      onboardingDone: user.onboardingDone ?? false,
      siteRole: user.siteRole ?? "USER",
      needsAgreementConsent: !user.acceptedParticipantAgreementAt || !user.acceptedCodeOfConductAt,
    },
  };
}
