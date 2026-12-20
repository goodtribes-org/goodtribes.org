// The left column of the three-column workspace (#840) takes over what the
// site header held on wide screens: the menu, search, conversations, your
// page and your profile. "full" shows a row with a label, "icon" only the
// symbol (the menu's "Bara symboler"), the label kept as tooltip/aria-label.
export type RailMode = "full" | "icon";

export const railRowClass = (mode: RailMode) =>
  `relative flex w-full items-center rounded-lg py-2 text-sm text-dark-slate/65 transition-colors hover:bg-dark-slate/[0.05] hover:text-dark-slate ${
    mode === "icon" ? "justify-center px-0" : "gap-3 pl-4 pr-2 text-left"
  }`;
