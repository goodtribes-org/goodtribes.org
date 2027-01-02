"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { PILL } from "./styles";

// "Visa fler" under a list (#1117). `from`: how many cards are shown now.
// When more have come, the first new one gets the focus, so whoever uses the
// keyboard goes on from there and not from the end of the page.
export default function MoreCards({ href, from }: { href: string | null; from: number }) {
  const t = useTranslations("Realize");
  const place = useRef<HTMLDivElement>(null);
  const asked = useRef<number | null>(null);
  useEffect(() => {
    if (asked.current === null || from <= asked.current) return;
    const first = place.current?.parentElement?.querySelectorAll<HTMLElement>("ul > li")[asked.current];
    asked.current = null;
    first?.querySelector("a")?.focus({ preventScroll: true });
  }, [from]);
  return (
    <div ref={place} className="mt-8 text-center">
      {href && <Link href={href} scroll={false} onClick={() => { asked.current = from; }} className={`${PILL} border-2 border-[#B84300] bg-white text-[#9A3300] hover:bg-[#FFF1E5] focus-visible:outline-navy`}>{t("more")}</Link>}
    </div>
  );
}
