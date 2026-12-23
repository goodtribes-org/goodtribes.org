// The pages of a project a visitor reads (the (public) layout): the story and
// its tabs. `path` is without the locale. The work rooms and /projects/new
// are not among them.
export function isProjectPage(path: string): boolean {
  return /^\/projects\/(?!new(?:\/|$))[^/]+(?:\/(?:stod|teamet|kommentarer|uppdateringar|faq))?\/?$/.test(path);
}
