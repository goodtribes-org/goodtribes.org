"use client";

import SideMenu from "@/components/SideMenu";
import { useProjectMenuContext } from "@/lib/projectMenuStore";

// The ☰ drawer is gone from the site (#1115). It is left only inside a
// project that still has the old layout (the flag projektet-pa-en-plats off),
// where a phone reaches the project's tools through it.
export default function ProjectDrawer() {
  const ctx = useProjectMenuContext();
  return ctx && !ctx.onePlace ? <SideMenu /> : null;
}
