import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import PublicTop from "../PublicTop";
import ProjectSky from "../ProjectSky";
import { pageColor } from "@/lib/projectColor";
import { toProxyUrl } from "@/lib/storageUrl";

// What a visitor reads about a project: the one page (#1064), and the few
// things with an address of their own (a piece of news, the finances). They
// share the project's sky and colour (#962). Arbetsyta has its own layout.
// Gated here too: Next renders a layout and its page in parallel, so the
// name must not leak from a draft on its own (see projectDraftGate).
export default async function ProjectPublicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, sdgGoals: true, storyColor: true, coverImageUrl: true } });
  if (!project) notFound();
  const color = pageColor(project);
  return (
    <div className="relative -mt-8 flex flex-1 flex-col overflow-x-clip" style={{ "--c": color, "--t": `color-mix(in oklab, ${color} 12%, white)` } as React.CSSProperties}>
      <ProjectSky picture={project.coverImageUrl ? toProxyUrl(project.coverImageUrl) : null} />
      <div data-project-inner className="flex flex-1 flex-col">
      <PublicTop slug={slug} locale={locale} />
      {children}
      </div>
    </div>
  );
}
