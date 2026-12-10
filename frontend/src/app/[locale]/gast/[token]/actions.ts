"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { joinAsGuest } from "@/lib/projectGuests";

// Gästlänken (#617): the visitor said yes, so they become a guest and land on
// the Dröm phase. A closed or unknown link sends them back to the link's page,
// which says so.
export async function acceptGuestLink(locale: string, token: string) {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(`/${locale}/gast/${token}`)}`);
  const { outcome, slug } = await joinAsGuest(token, userId);
  if ((outcome === "join" || outcome === "member") && slug) redirect(`/${locale}/projects/${slug}/ide`);
  redirect(`/${locale}/gast/${token}`);
}
