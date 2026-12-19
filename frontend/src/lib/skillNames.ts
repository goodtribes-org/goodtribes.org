// English names for skills (Codex review 2026-12-19). A skill has one stored
// name, written when someone adds it, almost always in Swedish. Rather than a
// new column, the skills in use publicly get a reviewed English name here,
// keyed on the stored name (unique). A skill not listed shows its stored name
// as before; its language isn't marked, since it can't be known for sure.
const SKILL_NAMES_EN: Record<string, string> = {
  Testare: "Testers",
  Översättare: "Translators",
};

export function skillName(name: string, locale: string): string {
  return locale === "en" ? (SKILL_NAMES_EN[name] ?? name) : name;
}
