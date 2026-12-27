// Låna en bra idé (#1032): which ideas are ready for everyone. An idea goes
// here once its sources have been read properly, and, if we offer it as a
// package to copy, once the people behind it know. Until then only site admins
// see it, and with none here the page doesn't exist for anyone else. Kept
// apart from the texts so the tab row can read it without them.
export const CLEARED_IDEAS: readonly string[] = [
  "kartan", "laga-tillsammans", "uppslagsverket", "bilfria-sondagar", "verkstaden", "plasten", "ge-bort", "stada-havet",
];

export const borrowPageOpen = () => CLEARED_IDEAS.length > 0;
export const isCleared = (id: string) => CLEARED_IDEAS.includes(id);
