import type { Locale } from "next-intl";
import { routing } from "@/i18n/routing";

// Same fallback idiom as getSitePage() in sitePages.ts: prefer a translated
// row for the requested locale, else fall back to the base (sv) columns —
// which stay canonical and are never removed. Callers pass an already
// Prisma-`include`d `translations` array; no extra query happens here.

interface ProjectBase {
  title: string;
  summary: string | null;
  description: string | null;
  // The language the base columns are written in (Project.contentLocale).
  contentLocale?: string | null;
}
// What the page shows, and in which language: put `lang` on the elements
// that show it, so a screen reader reads Swedish text on /en with a Swedish
// voice (WCAG 3.1.2, L5 read-through 19 Dec).
export interface ResolvedProjectContent {
  title: string;
  summary: string | null;
  description: string | null;
  lang: string;
}
interface ProjectTranslationRow {
  locale: string;
  title: string;
  summary: string | null;
  description: string | null;
}

export function resolveProjectContent<T extends ProjectBase>(
  project: T,
  translations: ProjectTranslationRow[] | undefined | false,
  locale: Locale
): ResolvedProjectContent {
  const base = { title: project.title, summary: project.summary, description: project.description, lang: project.contentLocale || routing.defaultLocale };
  if (locale === routing.defaultLocale || !translations || translations.length === 0) return base;
  const t = translations.find((t: ProjectTranslationRow) => t.locale === locale);
  return t ? { title: t.title, summary: t.summary, description: t.description, lang: t.locale } : base;
}

// Organisations and challenges (#834). They have no contentLocale column:
// the stored text is written in the platform's default language, the same
// assumption resolveProjectContent makes when contentLocale is unset. Each
// field falls back on its own and carries its own language, so a challenge
// with an English title but no English background reads both correctly.
type Localized<T> = { value: T; lang: string };

function pick<T>(own: T | null | undefined, base: T, locale: string): Localized<T> {
  return own != null && own !== "" ? { value: own, lang: locale } : { value: base, lang: routing.defaultLocale };
}

export function resolveOrgContent(
  org: { description: string | null },
  translations: { locale: string; description: string | null }[] | undefined | false,
  locale: Locale,
): { description: Localized<string | null> } {
  const t = locale === routing.defaultLocale || !translations ? undefined : translations.find((r) => r.locale === locale);
  return { description: pick(t?.description, org.description, locale) };
}

export function resolveChallengeContent(
  challenge: { title: string; description: string | null; supportText: string | null },
  translations: { locale: string; title: string; description: string | null; supportText: string | null }[] | undefined | false,
  locale: Locale,
): { title: Localized<string>; description: Localized<string | null>; supportText: Localized<string | null> } {
  const t = locale === routing.defaultLocale || !translations ? undefined : translations.find((r) => r.locale === locale);
  return {
    title: pick(t?.title, challenge.title, locale),
    description: pick(t?.description, challenge.description, locale),
    supportText: pick(t?.supportText, challenge.supportText, locale),
  };
}
