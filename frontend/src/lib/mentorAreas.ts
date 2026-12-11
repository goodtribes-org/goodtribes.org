// The areas a mentor can say they help with (the mentor application's list)
// and which area a kanban card's category points to. Plain data, so both the
// application form and "Behöver hjälp" on a card use the same list.

export const MENTOR_AREAS = [
  { value: "Teknik", key: "categoryTeknik" },
  { value: "Produktutveckling", key: "categoryProduktutveckling" },
  { value: "Design & UX", key: "categoryDesignUx" },
  { value: "Affärsutveckling", key: "categoryAffarsutveckling" },
  { value: "Fundraising", key: "categoryFundraising" },
  { value: "Kommunikation", key: "categoryKommunikation" },
  { value: "Juridik", key: "categoryJuridik" },
  { value: "Hälsa", key: "categoryHalsa" },
  { value: "Utbildning", key: "categoryUtbildning" },
  { value: "Miljö & Klimat", key: "categoryMiljoKlimat" },
  { value: "Samhälle", key: "categorySamhalle" },
  { value: "Data & AI", key: "categoryDataAi" },
] as const;

export type MentorArea = (typeof MENTOR_AREAS)[number]["value"];

export function isMentorArea(value: string): value is MentorArea {
  return MENTOR_AREAS.some((a) => a.value === value);
}

// A card's category (lib/kanbanCategories.ts) → the area suggested first when
// asking a mentor. Only a suggestion; the person picks.
const CARD_CATEGORY_AREA: Record<string, MentorArea> = {
  teknik: "Teknik",
  design: "Design & UX",
  ekonomi: "Fundraising",
  strategi: "Affärsutveckling",
  administration: "Affärsutveckling",
  community: "Samhälle",
};

export function suggestedMentorArea(cardCategory?: string | null): MentorArea {
  return (cardCategory && CARD_CATEGORY_AREA[cardCategory]) || "Affärsutveckling";
}

// How many mentors one "Behöver hjälp" asks at most.
export const MENTORS_PER_ASK = 3;

// Which mentors to ask: in order, leaving out people already in the project,
// the person asking and mentors who already have a pending request from it.
export function pickMentors<M extends { id: string; userId: string }>(
  candidates: M[],
  opts: { excludeUserIds: Iterable<string>; pendingMentorIds: Iterable<string>; limit?: number },
): M[] {
  const users = new Set(opts.excludeUserIds);
  const pending = new Set(opts.pendingMentorIds);
  return candidates.filter((m) => !users.has(m.userId) && !pending.has(m.id)).slice(0, opts.limit ?? MENTORS_PER_ASK);
}
