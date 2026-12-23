// The left column of the three-column workspace (#840) takes over what the
// site header held on wide screens: the menu, search, conversations, your
// page and your profile. "full" shows a row with a label, "icon" only the
// symbol (the menu's "Bara symboler"), the label kept as tooltip/aria-label.
//
// It looks like the ☰ menu (SideMenu), so the site feels like one place
// (#936, Niklas 2026-12-23): change the two together.
export type RailMode = "full" | "icon";

const base = "relative flex w-full items-center rounded-lg text-sm transition-colors";
const idle = "hover:bg-dry-sage/20 hover:text-dark-slate";

/** A row of its own, like the menu's "Startsida". */
export const railRowClass = (mode: RailMode) =>
  `${base} ${idle} py-2 text-dark-slate/80 ${mode === "icon" ? "justify-center px-0" : "gap-3 px-3 text-left"}`;

/** A section's heading, like the menu's "Upptäck". */
export const railSectionClass = (mode: RailMode) =>
  `gt-control ${base} py-2 font-semibold uppercase text-secondary-ink hover:text-dark-slate ${
    mode === "icon" ? "justify-center px-0" : "gap-3 px-3 text-left tracking-widest"
  }`;

/** An item in a section. */
export const railItemClass = (mode: RailMode, active = false) =>
  `gt-control ${base} py-1.5 ${mode === "icon" ? "justify-center px-0" : "pl-10 pr-2"} ${
    active ? "bg-mint font-semibold text-action" : `text-dark-slate/75 ${idle}`
  }`;
