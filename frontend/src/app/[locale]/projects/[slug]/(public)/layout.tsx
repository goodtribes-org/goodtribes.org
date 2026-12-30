import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectHero from "../ProjectHero";
import ProjectMenuRow from "../ProjectMenuRow";
import ProjectSky from "../ProjectSky";
import { pageColor } from "@/lib/projectColor";
import { toProxyUrl } from "@/lib/storageUrl";
import { auth } from "@/auth";
import { isOnePlace } from "@/lib/featureFlags";
import ProjectFrame from "../ProjectFrame";

// Every page of a project a visitor reads — Projektet, Stöd, Teamet,
// Kommentarer, Uppdateringar, FAQ — shares the menu row and the card on top;
// on the project's sky and in its own colour (#962);
// the page itself is only what's under them. Arbetsyta has its own layout.
// Gated here too: Next renders a layout and its page in parallel, so the
// card must not leak a draft's name on its own (see projectDraftGate).
export default async function ProjectPublicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  // Ett projekt, en plats (#1073): the same frame as the work; the card is then the first page's own.
  if (await isOnePlace((await auth())?.user?.id)) return <ProjectFrame slug={slug} open>{children}</ProjectFrame>;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, sdgGoals: true, storyColor: true, coverImageUrl: true } });
  if (!project) notFound();
  const color = pageColor(project);
  return (
    <div className="relative -mt-8 flex flex-1 flex-col overflow-x-clip" style={{ "--c": color, "--t": `color-mix(in oklab, ${color} 12%, white)` } as React.CSSProperties}>
      {/* The header with the project's name follows along (Niklas, #972). */}
      <style>{`@media(min-width:1024px){[data-site-header]{position:sticky;top:0;background:#fff}html{scroll-padding-top:calc(var(--header-h) + 15px)}}`}</style>
      <ProjectSky picture={project.coverImageUrl ? toProxyUrl(project.coverImageUrl) : null} />
      <div data-project-inner className="flex flex-1 flex-col">
      <ProjectMenuRow slug={slug} projectId={project.id} />
      <ProjectHero slug={slug} locale={locale} />
      {children}
      </div>
    </div>
  );
}
