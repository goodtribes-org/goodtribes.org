"use client";

import { ChevronLeft } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { LINK, PAGE } from "../pageStyle";

// On the few public pages with an address of their own (a piece of news, the
// finances): the way back to the project.
export default function BackToProject({ slug, label }: { slug: string; label: string }) {
  const path = usePathname().replace(/\/$/, "");
  if (path === `/projects/${slug}`) return null;
  return (
    <p className={`${PAGE} m-0 pt-4`}>
      <Link href={`/projects/${slug}`} className={LINK}><ChevronLeft aria-hidden className="h-5 w-5" />{label}</Link>
    </p>
  );
}
