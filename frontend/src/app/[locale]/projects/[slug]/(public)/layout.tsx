import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProjectHero from "../ProjectHero";
import ProjectMenuRow from "../ProjectMenuRow";

// Every page of a project a visitor reads — Projektet, Stöd, Teamet,
// Kommentarer, Uppdateringar, FAQ — shares the card and the menu row on top;
// the page itself is only what's under them. Arbetsyta has its own layout.
// Gated here too: Next renders a layout and its page in parallel, so the
// card must not leak a draft's name on its own (see projectDraftGate).
export default async function ProjectPublicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) notFound();
  return (
    <div className="flex flex-1 flex-col">
      <ProjectHero slug={slug} locale={locale} />
      <ProjectMenuRow slug={slug} projectId={project.id} />
      {children}
    </div>
  );
}
