import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { indexDocuments, ensureLocaleFilterable } from "@/lib/meili";
import { isSiteAdmin } from "@/lib/authz";


// Full reindex of every project/member (the ideas are projects since #620) — expensive (unpaginated
// findMany over all three tables) and previously gated on nothing but being
// logged in, which meant any authenticated user could trigger it on demand.
// Restricted to site admins, or an automated caller presenting CRON_SECRET
// (same bearer-token convention as the /api/cron/* routes) for scheduled
// resyncs.
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const isCronCall = !!cronSecret && request.headers.get("authorization") === `Bearer ${cronSecret}`;

  if (!isCronCall) {
    const session = await auth();
    if (!session?.user?.id || !(await isSiteAdmin(session.user.id))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const [projects, users] = await Promise.all([
    prisma.project.findMany({
      where: PUBLIC_PROJECT_WHERE,
      include: { owner: { select: { name: true } }, translations: true },
    }),
    prisma.user.findMany({
      where: { showProfile: true },
    }),
  ]);

  await Promise.all([
    ensureLocaleFilterable("projects"),
    indexDocuments(
      "projects",
      projects.flatMap((p) => {
        const base = {
          id: `project-${p.slug}`,
          type: "project",
          title: p.title,
          description: p.description ?? "",
          url: `/projects/${p.slug}`,
          phase: p.phase,
          sdgGoals: p.sdgGoals,
          ownerName: p.owner.name ?? "",
          locale: "sv",
        };
        const en = p.translations.find((t) => t.locale === "en");
        return en
          ? [base, { ...base, id: `project-${p.slug}__en`, title: en.title, description: en.description ?? "", locale: "en" }]
          : [base];
      })
    ),
    indexDocuments(
      "members",
      users.map((u) => ({
        id: `member-${u.id}`,
        type: "member",
        title: u.name ?? "",
        description: u.bio ?? "",
        url: `/members/${u.id}`,
      }))
    ),
  ]);

  return NextResponse.json({
    synced: {
      projects: projects.length,
      members: users.length,
    },
  });
}
