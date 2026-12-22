"use client";

import { useThreeColumns } from "./WorkspaceMode";

// How a step's fields and its save button look: large and calm in the
// three-column workspace (#929), as before elsewhere.
export function useFormLook() {
  const threeColumns = useThreeColumns();
  return threeColumns
    ? {
        threeColumns,
        label: "text-lg font-bold text-dark-slate",
        input: "min-h-12 w-full rounded-xl border border-[#B9C6CF] bg-white px-4 py-[11px] text-base text-dark-slate placeholder:text-secondary-ink focus:border-action focus:outline-none focus:ring-2 focus:ring-action/25",
        save: "inline-flex min-h-11 items-center justify-center rounded-full bg-action px-6 text-base font-bold text-white transition-colors hover:bg-action-hover disabled:opacity-60",
      }
    : {
        threeColumns,
        label: null,
        input: "rounded-lg border border-muted-teal/40 px-3 py-2 text-sm text-dark-slate focus:border-seagrass focus:outline-none",
        save: "rounded-lg bg-seagrass px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60",
      };
}
