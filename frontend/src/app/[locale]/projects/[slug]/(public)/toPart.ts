import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";

/** An old tab's address leads to its part of the one page (#1064), with whatever else the link carried. */
export async function toPart(slug: string, part: string, searchParams: Promise<Record<string, string | string[] | undefined>>): Promise<never> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") query.set(k, v);
  query.set("del", part);
  return redirect({ href: `/projects/${slug}?${query}`, locale: await getLocale() });
}
