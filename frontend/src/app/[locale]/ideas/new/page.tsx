import { permanentRedirect } from "next/navigation";
import type { Locale } from "next-intl";

// A new idea starts in Drömguiden (#234); since #620 there's no idea form at
// all. An Idéverkstaden thread becomes a project from /projects/new.
export default async function NewIdeaPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ fromThread?: string }>;
}) {
  const { locale } = await params;
  const { fromThread } = await searchParams;
  permanentRedirect(`/${locale}/projects/new${fromThread ? `?fromThread=${encodeURIComponent(fromThread)}` : ""}`);
}
