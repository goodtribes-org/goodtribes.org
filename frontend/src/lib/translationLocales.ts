import { routing } from "@/i18n/routing";

// The languages an organisation or a challenge can be translated into (#834):
// every locale the site has except the default one, which the stored text is in.
export const TRANSLATION_LOCALES = routing.locales.filter((l) => l !== routing.defaultLocale);

export function isTranslationLocale(locale: string): boolean {
  return (TRANSLATION_LOCALES as readonly string[]).includes(locale);
}
