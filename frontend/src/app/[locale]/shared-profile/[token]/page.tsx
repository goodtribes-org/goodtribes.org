import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import MessageButton from "@/components/MessageButton";
import { getTranslations } from "next-intl/server";
import { getContributions } from "@/lib/contributions";
import { loadRecommendations } from "@/lib/recommendations";
import { shareLinkState } from "@/lib/profileShare";
import { Recommendations } from "../../members/[id]/ProfileExperience";
import ContributionCards from "../../members/[id]/ContributionCards";

// "Dela med en arbetsgivare" (PRD 4i): the profile as the person chose to
// show it to one employer. Opens for anyone with the link, whatever
// showProfile says — the token is the permission. Never shows tokens, votes,
// social links or contact details; an employer gets in touch through
// GoodTribes' messages.

export const dynamic = "force-dynamic";

async function loadLink(token: string) {
  const link = await prisma.profileShareLink.findUnique({
    where: { token },
    select: {
      id: true, userId: true, expiresAt: true, revokedAt: true,
      showContributions: true, showRecommendations: true, showSkills: true, showThanks: true,
      user: {
        select: {
          name: true, image: true, bio: true, lookingFor: true, suspendedAt: true,
          skills: { select: { skill: { select: { id: true, name: true, slug: true } } } },
        },
      },
    },
  });
  if (!link || shareLinkState(link) !== "active" || link.user.suspendedAt) return null;
  return link;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; token: string }> }): Promise<Metadata> {
  const { locale, token } = await params;
  const t = await getTranslations({ locale, namespace: "ProfileShare" });
  const link = await loadLink(token);
  return {
    title: link ? t("pageTitle", { name: link.user.name ?? t("someone") }) : t("notFoundTitle"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function SharedProfilePage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  const link = await loadLink(token);
  if (!link) notFound();

  const t = await getTranslations({ locale, namespace: "ProfileShare" });
  const tp = await getTranslations({ locale, namespace: "MemberProfilePage" });
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const isOwner = viewerId === link.userId;
  const member = link.user;
  const name = member.name ?? t("someone");

  // Count the opening, never who opened it. The owner's own look doesn't count.
  // Behind the agreements (ConsentGate) it hasn't been opened yet.
  if (!isOwner && !session?.user?.needsAgreementConsent) {
    await prisma.profileShareLink.update({
      where: { id: link.id },
      data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    });
  }

  const [contributions, recommendations] = await Promise.all([
    link.showContributions || link.showThanks ? getContributions(link.userId) : Promise.resolve(null),
    link.showRecommendations ? loadRecommendations(link.userId, false) : Promise.resolve([]),
  ]);
  const projects = contributions?.projects ?? [];
  const thanks = contributions?.thanks;
  const skills = member.skills.map((s) => s.skill);
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const until = link.expiresAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="max-w-2xl">
      {isOwner && (
        <p className="mb-4 rounded-lg border border-coral/30 bg-coral/10 px-4 py-2 text-sm text-dark-slate">
          {t("ownerNote")}
        </p>
      )}
      <div className="mb-6 rounded-lg border border-seagrass/30 bg-seagrass/10 px-4 py-3 text-sm text-dark-slate">
        <p className="font-semibold">{t("bannerTitle", { name })}</p>
        <p className="text-dark-slate/70">{t("bannerBody", { date: until, name })}</p>
      </div>

      <div className="mb-8 flex items-start gap-6">
        {member.image ? (
          <img src={member.image} alt={name} className="h-20 w-20 flex-shrink-0 rounded-full object-cover" />
        ) : (
          <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-full bg-dry-sage text-2xl font-semibold text-dark-slate">
            {initials}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="mb-1 text-3xl font-bold">{name}</h1>
          {member.lookingFor && (
            <p className="mt-2 text-sm">
              <span className="rounded-full bg-seagrass/10 px-3 py-1 font-medium text-seagrass">{t("lookingFor", { text: member.lookingFor })}</span>
            </p>
          )}
          {!isOwner && (
            <div className="mt-3">
              {viewerId ? (
                <MessageButton toUserId={link.userId} toUserName={name} />
              ) : (
                <p className="text-xs text-dark-slate/60">
                  {t.rich("contactLogin", {
                    name,
                    link: (chunks) => (
                      <Link href={`/login?callbackUrl=${encodeURIComponent(`/${locale}/shared-profile/${token}`)}`} className="font-semibold text-coral hover:underline">
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {member.bio && (
        <section className="mb-8">
          <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-dark-slate/60">{tp("aboutHeading")}</h2>
          <p className="text-dark-slate">{member.bio}</p>
        </section>
      )}

      {link.showSkills && skills.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-dark-slate/60">{tp("skillsHeading")}</h2>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span key={skill.id} className="rounded-full bg-dry-sage px-3 py-1 text-sm text-dark-slate">{skill.name}</span>
            ))}
          </div>
        </section>
      )}

      {link.showContributions && projects.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-1 text-sm font-medium uppercase tracking-wide text-dark-slate/60">{tp("contributionsHeading")}</h2>
          <p className="mb-3 text-sm font-semibold text-dark-slate">
            {tp("contributionsSummary", { tasks: contributions!.tasksDone, projects: projects.length })}
          </p>
          <ContributionCards projects={projects} locale={locale} isSelf={false} />
        </section>
      )}

      {link.showRecommendations && recommendations.length > 0 && (
        <Recommendations
          recipientId={link.userId}
          recipientName={name}
          items={recommendations.map((r) => ({ ...r, at: r.at.toISOString() }))}
          isSelf={false}
          viewerId={null}
          writable={[]}
        />
      )}

      {link.showThanks && thanks && thanks.recent.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-dark-slate/60">{tp("thanksHeading")}</h2>
          <ul className="flex flex-col gap-3">
            {thanks.recent.map((k, i) => (
              <li key={i} className="rounded-lg border-l-4 border-coral/40 bg-white px-4 py-3">
                <p className="text-sm text-dark-slate">&ldquo;{k.message}&rdquo;</p>
                {(k.from || k.project) && (
                  <p className="mt-1 text-xs text-dark-slate/50">– {[k.from, k.project].filter(Boolean).join(", ")}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-xs text-dark-slate/50">{t("footer")}</p>
    </div>
  );
}
