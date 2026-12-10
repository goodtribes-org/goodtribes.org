import { getLocale } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PROPOSABLE_DOCUMENTS, type DocumentEntity } from "@/lib/proposableFields";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { canCommentOnFields, canResolveFieldThreads, loadFieldThreads } from "@/lib/fieldComments";
import FieldCommentsPanel, { type PanelThread } from "@/components/FieldCommentsPanel";

// Kommentarer på varje fält (#595): every thread on one document's fields,
// for the project's real members (and site admins), and on the Dröm phase's
// documents for guests through the guest link (#617). Nothing for others.
export default async function DocumentComments({ slug, entity }: { slug: string; entity: DocumentEntity }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project || !(await canCommentOnFields(project.id, userId, entity))) return null;
  const canResolve = await canResolveFieldThreads(project.id, userId);

  const [threads, labelOf] = await Promise.all([loadFieldThreads(project.id, entity), revisionFieldLabels(await getLocale())]);
  const shortLabel = (field: string) => labelOf(field).split(" · ").pop() ?? field;
  const fields = (PROPOSABLE_DOCUMENTS[entity].fields as readonly string[]).map((f) => ({ field: `${entity}.${f}`, label: shortLabel(`${entity}.${f}`) }));
  const toItem = (c: (typeof threads)[number]["root"]) => ({
    id: c.id,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
    viaAssistant: c.viaAssistant,
    author: { id: c.author.id, name: c.author.name },
  });
  const panelThreads: PanelThread[] = threads.map((t) => ({
    field: t.root.field,
    label: shortLabel(t.root.field),
    resolved: t.resolved,
    root: toItem(t.root),
    replies: t.replies.map(toItem),
  }));

  return <FieldCommentsPanel slug={slug} fields={fields} threads={panelThreads} currentUserId={userId} canResolve={canResolve} />;
}
