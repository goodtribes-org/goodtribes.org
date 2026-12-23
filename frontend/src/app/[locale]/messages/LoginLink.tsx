"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/** "Logga in", and back to the very topic you were reading. */
export default function LoginLink({ className }: { className: string }) {
  const t = useTranslations("Forum");
  const locale = useLocale();
  const path = usePathname();
  const query = useSearchParams().toString();
  return <Link href={`/login?callbackUrl=${encodeURIComponent(`/${locale}${path}${query ? `?${query}` : ""}`)}`} className={className}>{t("login")}</Link>;
}
