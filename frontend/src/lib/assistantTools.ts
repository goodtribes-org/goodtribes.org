import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { logActivity } from "@/lib/activity";
import { canEditProjectContent, isRealMember } from "@/lib/authz";
import { getYourTribe } from "@/lib/yourTribe";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { cardPhaseFor } from "@/lib/phaseWork";
import { getFieldProvenance, recordAiWrite } from "@/lib/fieldProvenance";
import { MARKET_SCAN_FIELD_KEYS } from "@/lib/marketScan";
import { safeExternalUrl } from "@/lib/impactReports";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { publishToKanban } from "@/lib/redis";
import type { AssistantActor } from "@/lib/assistantOAuth";
import { LEAN_CANVAS_FIELDS, LEAN_CANVAS_STORED_FIELDS, type LeanCanvasField } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { MARKET_SCAN_TYPES, MATERIAL_NOTE, ToolInputError, WRITE_TOOLS, str } from "@/lib/assistantToolRules";

// What the tools of a member's own assistant do (#590). Every tool acts as
// the member and checks the member's rights exactly as the site does; the
// writes go through the same paths as the pages and are logged in
// AssistantAction. Nothing here starts GoodTribes' own AI, mints tokens or
// moves a card to Done.

type Ctx = { actor: AssistantActor; origin: string };

const OPEN_COLUMNS = ["BACKLOG", "TODO", "DOING", "REVIEW"];

async function memberProject(slug: string, userId: string) {
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, summary: true, description: true, phase: true, publishedAt: true, removedAt: true, hiddenAt: true, contentLocale: true },
  });
  if (!project || project.removedAt || !(await isRealMember(project.id, userId))) throw new ToolInputError("Projektet finns inte, eller så är du inte medlem i det.");
  return project;
}

async function memberCard(cardId: string, userId: string) {
  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { id: true, title: true, column: true, assigneeId: true, source: true, projectSlug: true, project: { select: { id: true, removedAt: true } } },
  });
  if (!card || card.project.removedAt || !(await isRealMember(card.project.id, userId))) throw new ToolInputError("Kortet finns inte, eller så är du inte medlem i projektet.");
  return card;
}

async function logAction(ctx: Ctx, tool: string, projectId: string | null, targetId: string | null) {
  await prisma.assistantAction.create({ data: { connectionId: ctx.actor.connectionId, userId: ctx.actor.userId, projectId, tool, targetId } });
  logger.info("assistant action", { tool, connectionId: ctx.actor.connectionId, userId: ctx.actor.userId, projectId, targetId });
}

const projectUrl = (ctx: Ctx, slug: string, path = "") => `${ctx.origin}/projects/${slug}${path}`;

async function myProjects(ctx: Ctx) {
  const rows = await prisma.projectMember.findMany({
    where: { userId: ctx.actor.userId, role: { not: "FOLLOWER" }, project: { removedAt: null, hiddenAt: null, archivedAt: null } },
    select: { role: true, project: { select: { slug: true, title: true, phase: true, publishedAt: true } } },
    orderBy: { joinedAt: "asc" },
  });
  return rows.map((r) => ({ slug: r.project.slug, title: r.project.title, phase: r.project.phase, role: r.role, draft: !r.project.publishedAt, url: projectUrl(ctx, r.project.slug) }));
}

async function myTodo(ctx: Ctx) {
  const tribe = await getYourTribe(ctx.actor.userId, Date.now(), { lastEvents: false });
  return { total: tribe.todoTotal, items: tribe.todos.map((t) => ({ ...t, href: `${ctx.origin}${t.href}` })) };
}

async function readProject(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx.actor.userId);
  const [canvas, provenance, labels, scan, cards] = await Promise.all([
    prisma.leanCanvas.findUnique({ where: { projectSlug: p.slug } }),
    getFieldProvenance(p.id, "leanCanvas"),
    getCanvasFieldLabels(p.contentLocale ?? "sv"),
    prisma.marketScanEntry.findMany({ where: { projectSlug: p.slug }, orderBy: { createdAt: "asc" }, select: { type: true, name: true, description: true, sourceUrl: true, linkedField: true, confirmedAt: true } }),
    prisma.kanbanCard.findMany({
      where: { projectSlug: p.slug, column: { in: OPEN_COLUMNS } },
      orderBy: [{ column: "asc" }, { order: "asc" }],
      take: 100,
      select: { id: true, title: true, description: true, column: true, phase: true, stepKey: true, dueDate: true, assignee: { select: { id: true, name: true } } },
    }),
  ]);
  const c = (canvas ?? {}) as Record<string, unknown>;
  return {
    note: MATERIAL_NOTE,
    project: { slug: p.slug, title: p.title, summary: p.summary, description: p.description, phase: p.phase, draft: !p.publishedAt, url: projectUrl(ctx, p.slug) },
    canvas: LEAN_CANVAS_FIELDS.map((f) => {
      const value = typeof c[f] === "string" ? (c[f] as string) : "";
      const author = provenance[f]?.author;
      return { block: f, label: labels[`leanCanvas.${f}`] ?? f, status: !value.trim() ? "tom" : author === "AI" ? "Antagande" : "skriven av teamet", text: value || null };
    }),
    marketScan: scan.map((e) => ({ ...e, confirmed: !!e.confirmedAt, confirmedAt: undefined })),
    marketScanFields: MARKET_SCAN_FIELD_KEYS,
    openCards: cards.map((k) => ({ ...k, mine: k.assignee?.id === ctx.actor.userId, url: projectUrl(ctx, p.slug, `/tasks?card=${k.id}`) })),
  };
}

async function createCard(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx.actor.userId);
  const title = str(args, "title", 200)!;
  const description = str(args, "description", 4000, false);
  const max = await prisma.kanbanCard.aggregate({ where: { projectSlug: p.slug, column: "TODO" }, _max: { order: true } });
  const card = await prisma.kanbanCard.create({
    data: {
      projectSlug: p.slug, title, description: description ?? null, column: "TODO", order: (max._max.order ?? -1) + 1,
      createdById: ctx.actor.userId, category: CATEGORY_ORDER[0], phase: cardPhaseFor(p.phase), viaAssistantUserId: ctx.actor.userId,
    },
  });
  await logActivity(p.id, ctx.actor.userId, "task_created", { title: card.title, cardId: card.id, description: card.description, viaAssistant: true });
  await logAction(ctx, "create_card", p.id, card.id);
  const broadcastCard = await prisma.kanbanCard.findUnique({
    where: { id: card.id },
    include: { assignee: { select: { id: true, name: true, image: true } }, createdBy: { select: { name: true, image: true } }, subtasks: { orderBy: { order: "asc" } } },
  });
  publishToKanban(p.slug, { action: "created", card: broadcastCard });
  return { created: { id: card.id, title: card.title, column: "TODO", url: projectUrl(ctx, p.slug, `/tasks?card=${card.id}`) } };
}

async function submitCardForReview(ctx: Ctx, args: Record<string, unknown>) {
  const card = await memberCard(str(args, "card_id", 100)!, ctx.actor.userId);
  if (card.assigneeId !== ctx.actor.userId) throw new ToolInputError("Du kan bara skicka kort du själv är ansvarig för till Granska.");
  if (card.column === "REVIEW" || card.column === "DONE") throw new ToolInputError(`Kortet ligger redan i ${card.column === "DONE" ? "Klar" : "Granska"}.`);
  // Marked first, so whoever is moving it can't approve their own
  // assistant's work (kanbanMove.ts).
  await prisma.kanbanCard.update({ where: { id: card.id }, data: { viaAssistantUserId: ctx.actor.userId } });
  const res = await moveKanbanCard(card.id, "REVIEW", ctx.actor.userId);
  if (res && "error" in res && res.error) throw new ToolInputError(String(res.error));
  await logAction(ctx, "submit_card_for_review", card.project.id, card.id);
  return { submitted: { id: card.id, title: card.title, column: "REVIEW", note: "En annan ledare godkänner kortet. Först då betalas tokens." } };
}

async function commentOnCard(ctx: Ctx, args: Record<string, unknown>) {
  const card = await memberCard(str(args, "card_id", 100)!, ctx.actor.userId);
  const text = str(args, "text", 4000)!;
  const comment = await prisma.kanbanCardComment.create({ data: { cardId: card.id, authorId: ctx.actor.userId, body: text, viaAssistant: true } });
  await logAction(ctx, "comment_on_card", card.project.id, comment.id);
  return { commented: { cardId: card.id, commentId: comment.id } };
}

async function writeCanvasBlock(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx.actor.userId);
  if (!(await canEditProjectContent(p.id, ctx.actor.userId))) throw new ToolInputError("Du får inte ändra canvasen i det här projektet.");
  const block = str(args, "block", 60)! as LeanCanvasField;
  if (!(LEAN_CANVAS_FIELDS as readonly string[]).includes(block)) throw new ToolInputError(`Okänt block: ${block}. Se read_project.`);
  const text = str(args, "text", 4000)!;
  const existing = await prisma.leanCanvas.findUnique({ where: { projectSlug: p.slug } });
  const current = (existing as Record<string, unknown> | null)?.[block];
  if (typeof current === "string" && current.trim()) return { kept: block, note: "Blocket har redan text och lämnades orört. Föreslå ändringen för teamet i stället, till exempel som en kommentar." };
  const canvas = await prisma.leanCanvas.upsert({
    where: { projectSlug: p.slug },
    create: { projectSlug: p.slug, [block]: text, updatedById: ctx.actor.userId },
    update: { [block]: text, updatedById: ctx.actor.userId },
  });
  await prisma.leanCanvasVersion.create({ data: { projectSlug: p.slug, savedById: ctx.actor.userId, ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, canvas[f]])) } });
  // An assistant's text is a draft, like GoodTribes' own: Antagande until
  // the team edits it.
  await recordAiWrite(prisma, { projectId: p.id, entity: "leanCanvas", field: block, status: "ANTAR" });
  await logAction(ctx, "write_canvas_block", p.id, block);
  return { written: block, status: "Antagande", url: projectUrl(ctx, p.slug, "/lean-canvas") };
}

async function saveMarketScanFindings(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx.actor.userId);
  if (!(await canEditProjectContent(p.id, ctx.actor.userId))) throw new ToolInputError("Du får inte ändra omvärldsbevakningen i det här projektet.");
  const list = args.findings;
  if (!Array.isArray(list) || list.length === 0 || list.length > 10) throw new ToolInputError("findings ska vara 1–10 fynd.");
  const fields = new Set(MARKET_SCAN_FIELD_KEYS);
  const rows = list.map((raw, i) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const type = MARKET_SCAN_TYPES[String(f.type) as keyof typeof MARKET_SCAN_TYPES];
    if (!type) throw new ToolInputError(`Fynd ${i + 1}: okänd typ.`);
    const url = safeExternalUrl(str(f, "source_url", 500));
    if (!url || !url.startsWith("https://")) throw new ToolInputError(`Fynd ${i + 1}: källan måste vara en https-länk.`);
    const linkedField = str(f, "linked_field", 80)!;
    if (!fields.has(linkedField)) throw new ToolInputError(`Fynd ${i + 1}: okänt fält ${linkedField}. Se marketScanFields i read_project.`);
    return {
      projectSlug: p.slug, type, name: str(f, "name", 200)!, description: str(f, "description", 2000)!,
      relevanceNote: str(f, "relevance", 1000, false) ?? null, sourceUrl: url, linkedField,
      createdById: ctx.actor.userId, viaAssistant: true,
    };
  });
  await prisma.marketScanEntry.createMany({ data: rows });
  await logAction(ctx, "save_market_scan_findings", p.id, String(rows.length));
  return { saved: rows.length, note: "Fynden står som obekräftade tills någon i teamet markerar dem ✓ Stämmer.", url: projectUrl(ctx, p.slug, "/ide?step=market_scan_partners") };
}

const HANDLERS: Record<string, (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown>> = {
  my_projects: (ctx) => myProjects(ctx),
  my_todo: (ctx) => myTodo(ctx),
  read_project: readProject,
  create_card: createCard,
  submit_card_for_review: submitCardForReview,
  comment_on_card: commentOnCard,
  write_canvas_block: writeCanvasBlock,
  save_market_scan_findings: saveMarketScanFindings,
};

export async function runAssistantTool(ctx: Ctx, name: string, args: Record<string, unknown>): Promise<{ text: string; isError?: boolean }> {
  const handler = HANDLERS[name];
  if (!handler) return { text: `Okänt verktyg: ${name}`, isError: true };
  if (WRITE_TOOLS.has(name) && ctx.actor.scope !== "SUGGEST") return { text: "Kopplingen får bara läsa. Medlemmen kan ändra det under Mitt GoodTribes → Kopplingar.", isError: true };
  try {
    return { text: JSON.stringify(await handler(ctx, args)) };
  } catch (e) {
    if (e instanceof ToolInputError) return { text: e.message, isError: true };
    logger.error("assistant tool failed", { tool: name, connectionId: ctx.actor.connectionId, error: e instanceof Error ? e.message : String(e) });
    return { text: "Något gick fel hos GoodTribes. Försök igen senare.", isError: true };
  }
}
