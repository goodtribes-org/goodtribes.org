import { redirect } from "@/i18n/navigation";
import type { Locale } from "next-intl";

// Upptäck (#685): the tabs live on the lists themselves; the address leads to the first.
export default async function DiscoverPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  redirect({ href: "/projects", locale });
}
