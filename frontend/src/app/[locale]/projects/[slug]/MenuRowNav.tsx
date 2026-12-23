"use client";

import { usePathname } from "next/navigation";
import TabRow, { type TabEntry } from "@/components/TabRow";

// The project's menu row (#383): the chosen entry follows the address, so one
// layout can hold the row for every page. The look is TabRow's.
export type MenuEntry = TabEntry;

export default function MenuRowNav({ slug, entries, label }: { slug: string; entries: MenuEntry[]; label: string }) {
  const path = usePathname();
  // ".../projects/<slug>" or ".../projects/<slug>/<section>/..."
  const section = (path.split(`/projects/${slug}`)[1] ?? "").split("/")[1] ?? "";
  const active = entries.find((e) => e.key === section)?.key ?? null;
  return <TabRow entries={entries} active={active} label={label} color="var(--c, #0B7A0B)" className="mt-6 w-[calc(100%-32px)] sm:w-[calc(100%-64px)]" />;
}
