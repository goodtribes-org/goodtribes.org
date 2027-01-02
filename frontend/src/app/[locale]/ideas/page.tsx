import type { Locale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { listUrl } from "@/lib/listUrl";

// The open dreams are in the same list as the projects since #1117. Links
// here keep their search and their choice. One given away has its own page
// (/ideas/given/<id>), and /ideas/<id> leads to the project it became (#620).
export default async function OpenDreamsPage({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale }, sp] = await Promise.all([params, searchParams]);
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  redirect({ href: listUrl("/projects", { q: one("q"), sdg: one("sdg"), behov: one("driver") === "1" ? "driver" : "open" }), locale });
}
