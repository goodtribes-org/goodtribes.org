import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { toPart } from "../toPart";

// Was a tab of its own; now a part of the project's one page (#1064).
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  return toPart(slug, "fragor", searchParams);
}
