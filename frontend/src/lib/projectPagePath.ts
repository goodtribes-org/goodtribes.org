// The pages of a project a visitor reads (the (public) layout): the one page,
// its news and its finances (the old tabs lead there). `path` is without the locale. The work rooms and /projects/new
// are not among them.
export function isProjectPage(path: string): boolean {
  return /^\/projects\/(?!new(?:\/|$))[^/]+(?:\/(?:stod|teamet|kommentarer|uppdateringar(?:\/[^/]+)?|faq|ekonomi))?\/?$/.test(path);
}

// The foundation's own money, on the same sky.
export const isMoneyPage = (path: string): boolean => /^\/ekonomi\/?$/.test(path);

// So does a test journey's own page.
export const isTestJourneyPage = (path: string): boolean => /^\/provresa\/[^/]+\/?$/.test(path);

// A dream given away without a name stands on the same sky.
export const isGivenDreamPage = (path: string): boolean => /^\/ideas\/given\/[^/]+\/?$/.test(path);
