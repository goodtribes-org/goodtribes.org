import type { ConfirmationState } from "@/lib/impactConfirmation";

// What the phase pages show of people who aren't in the project, to someone
// who isn't in the team: testers, partners and participants. Pure, and run on
// the server, so a name that isn't meant for the reader never leaves it.

type Test = { id: string; who: string; happened: string | null };
/** The team reads who tried it and what happened; everyone else how it went. */
export const testsFor = <T extends Test>(inside: boolean, tests: T[]): (Omit<T, "who"> & { who: string | null })[] =>
  inside ? tests : tests.map((x) => ({ ...x, who: null, happened: null }));

export type PartnerLink = {
  id: string;
  /** Whom the team sent the link to: the team's own note. */
  label: string | null;
  state: ConfirmationState;
  date: string;
  confirmerName: string | null;
  confirmerOrg: string | null;
  comment: string | null;
  showOrgPublicly: boolean;
};
/** The form promises that only the team reads a partner's name and comment, and the organisation is named only with a yes. */
export const partnerLinksFor = (inside: boolean, links: PartnerLink[]): PartnerLink[] =>
  inside
    ? links
    : links
        .filter((l) => l.state === "confirmed")
        .map((l) => ({ ...l, label: null, confirmerName: null, comment: null, confirmerOrg: l.showOrgPublicly ? l.confirmerOrg : null }));

type Voice = { voiceQuote: string | null; voiceWho: string | null; voiceConsent: boolean } | null;
/** A participant's words leave the team only with their consent. */
export const voiceFor = (inside: boolean, f: Voice) => {
  const show = inside || !!f?.voiceConsent;
  return { quote: show ? (f?.voiceQuote ?? null) : null, who: show ? (f?.voiceWho ?? null) : null, consent: !!f?.voiceConsent };
};

/** The voice is changed by the team, never proposed from outside. */
export const isTeamOnlyField = (field: string) => field === "impactFollowup.voiceQuote" || field === "impactFollowup.voiceWho";
