// Carries the signup form's agreement checkboxes across the magic link: the
// form sets this cookie (value: the email it accepted for), and
// `acceptAgreementsFromSignup` records the acceptance on the first
// authenticated page load. See agreements-actions.ts.
export const SIGNUP_CONSENT_COOKIE = "gt_signup_consent";

// One day: long enough to find the email, short enough not to linger.
export const SIGNUP_CONSENT_MAX_AGE = 60 * 60 * 24;

export function hasSignupConsentCookie(cookie: string): boolean {
  return cookie.split(";").some((c) => c.trim().startsWith(`${SIGNUP_CONSENT_COOKIE}=`));
}

/** A new load, not a refresh inside the page: whatever starts there starts once, for whoever is signed in. */
export const reloadPage = () => window.location.reload();
/** Someone else is signed in now: nothing of the page before, or what its address asks for, comes along. */
export const leaveForStart = (pathname: string) => window.location.replace(pathname.match(/^\/(sv|en)(?=\/|$)/)?.[0] ?? "/");
export const dropSignupConsentCookie = () => { document.cookie = `${SIGNUP_CONSENT_COOKIE}=; path=/; max-age=0; samesite=lax`; };

/** The address, when it carries one person's own dream (?guide, ?h) or choice (?do); null otherwise. The same in both languages. */
export function personalAddress(pathname: string, search: string): string | null {
  const p = new URLSearchParams(search);
  return p.has("guide") || p.has("h") || p.has("do") ? `${pathname.replace(/^\/(sv|en)(?=\/|$)/, "")}?${search}` : null;
}

/**
 * Remembers in this tab who first opened a personal address, and says if it
 * was someone else. A new load starts from nothing, so without this whoever
 * had signed in meanwhile got the first person's dream and like (Codex,
 * 29cd073f3). The mail's link in a new tab or on another device is unaffected.
 */
export function openedBySomeoneElse(address: string, userId: string): boolean {
  const key = `gt:opened-by:${address}`;
  try {
    const first = sessionStorage.getItem(key);
    if (first) return first !== userId;
    sessionStorage.setItem(key, userId);
  } catch {}
  return false;
}

/** acceptAgreements: someone else is signed in now, or nobody. */
export const ANOTHER_USER = "another_user";

export type Waiting = { kind: "dream" | "invite"; text: string };
