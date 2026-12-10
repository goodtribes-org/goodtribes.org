import { cache } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { canViewDraft } from "@/lib/projectVisibility";
import { isDreamGuest } from "@/lib/projectGuests";

// 404s a draft (#226) for anyone who may not see it. The shared project
// layout uses it, and so does every generateMetadata under /projects/[slug]:
// a page's metadata is resolved even when its layout 404s, so without this
// a draft's title and description would still reach the browser. Cached per
// request, so the layout and the metadata share one lookup.
//
// "dreamGuest" (#617) also lets in a guest who came through an open guest
// link. Only the two shared layouts and the Dröm phase's own pages
// (DREAM_GUEST_PAGES) pass it; every other page calls the gate without it,
// so a guest who wanders to the board, the chat or the money gets a 404.
export const notFoundUnlessVisible = cache(async (slug: string, allow?: "dreamGuest"): Promise<void> => {
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, publishedAt: true, removedAt: true } });
  // A missing project is the page's own notFound(), as before. A removed one
  // (steg 15, #563) is gated like a draft: members and site admins only.
  if (!project || (project.publishedAt && !project.removedAt)) return;
  const userId = (await auth())?.user?.id;
  if (await canViewDraft(project.id, userId)) return;
  // A removed project stays with its members, guests or not.
  if (allow === "dreamGuest" && !project.removedAt && (await isDreamGuest(project.id, userId))) return;
  notFound();
});
