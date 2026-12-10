export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { findGuestLink } from "@/lib/projectGuests";
import { isRealMember, isSiteAdmin } from "@/lib/authz";
import { acceptGuestLink } from "./actions";

// The link isn't something to index or preview: a draft's name must not
// leave through a link card.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Gästlänken till Drömfasen (#617). Opening it doesn't change anything; the
// visitor logs in and says yes, and becomes a guest who can read the Dröm
// phase's pages and comment on them. Members go straight in.
export default async function GuestLinkPage({ params }: { params: Promise<{ locale: Locale; token: string }> }) {
  const { locale, token } = await params;
  const [session, t, link] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectGuest" }), findGuestLink(token)]);
  if (!link || link.project.removedAt) notFound();
  const userId = session?.user?.id;
  if (userId && ((await isRealMember(link.project.id, userId)) || (await isSiteAdmin(userId)))) {
    redirect(`/${locale}/projects/${link.project.slug}/ide`);
  }

  const here = `/${locale}/gast/${token}`;
  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dark-slate/45">{t("pageEyebrow")}</p>
      {link.closedAt ? (
        <>
          <h1 className="mt-2 text-2xl font-bold text-dark-slate">{t("closedHeading")}</h1>
          <p className="mt-3 text-sm text-dark-slate/70">{t("closedBody")}</p>
        </>
      ) : (
        <>
          <h1 className="mt-2 text-2xl font-bold text-dark-slate">{link.project.title}</h1>
          <p className="mt-3 text-sm text-dark-slate/70">{t("pageBody")}</p>
          <p className="mt-2 text-xs text-dark-slate/50">{t("pageLimits")}</p>
          <div className="mt-6 rounded-lg border border-muted-teal/30 p-6">
            {userId ? (
              <form action={acceptGuestLink.bind(null, locale, token)}>
                <button type="submit" className="w-full rounded bg-coral px-6 py-3 font-bold text-white transition-colors hover:bg-watermelon">
                  {t("accept")}
                </button>
              </form>
            ) : (
              <>
                <p className="mb-4 text-sm text-dark-slate/70">{t("loginFirst")}</p>
                <a href={`/${locale}/login?callbackUrl=${encodeURIComponent(here)}`} className="inline-block w-full rounded bg-coral px-6 py-3 font-bold text-white transition-colors hover:bg-watermelon">
                  {t("login")}
                </a>
              </>
            )}
          </div>
        </>
      )}
      <p className="mt-6 text-sm">
        <Link href="/" className="text-coral hover:underline">{t("home")}</Link>
      </p>
    </div>
  );
}
