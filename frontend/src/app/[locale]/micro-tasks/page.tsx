import type { Locale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { listUrl } from "@/lib/listUrl";
import { REALIZE } from "@/lib/siteSections";

const KEYS = ["q", "sdg", "form", "phase", "time", "place"];

// The tasks are on Förverkliga since #1117. Links here keep what was chosen.
export default async function FirstTasksPage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale }, sp] = await Promise.all([params, searchParams]);
  redirect({ href: listUrl(REALIZE, Object.fromEntries(KEYS.map((k) => [k, typeof sp[k] === "string" ? sp[k] : undefined]))), locale });
}
