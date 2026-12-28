import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { isStartPage, safeCallbackPath } from "@/lib/callbackPath";
import { APP_URL, buildMetadata } from "@/lib/metadata";
import type { Metadata } from "next";
import ProjectSky from "../projects/[slug]/ProjectSky";
import WelcomeTalk from "./WelcomeTalk";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "WelcomePage" });
  return buildMetadata({ locale, path: "/welcome", title: t("pageTitle") });
}

// Where Auth.js sends someone right after their first sign-in (pages.newUser):
// a short conversation, one question at a time (#1046). Someone on their way to
// a dream, an invitation or another page is only asked for their name.
export default async function WelcomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { locale } = await params;
  const [session, sp] = await Promise.all([auth(), searchParams]);
  if (!session?.user?.id) redirect(`/${locale}/login`);

  const path = safeCallbackPath(sp.callbackUrl, APP_URL);
  const back = path && !isStartPage(path) ? path : null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true, image: true, bio: true } });
  // Named after what waits: the dream someone just told, or the invitation.
  const to = back?.replace(/^\/(sv|en)(?=\/)/, "") ?? "";
  const start = to.startsWith("/projects/new") ? "nameDream" : to.startsWith("/invite/") ? "nameInvite" : back ? "nameContinue" : "name";

  return (
    <div data-project-inner className="px-4 pb-16">
      <ProjectSky picture={null} />
      <WelcomeTalk start={start} back={back} current={{ name: user?.name ?? "", bio: user?.bio ?? "", image: user?.image ?? null }} />
    </div>
  );
}
