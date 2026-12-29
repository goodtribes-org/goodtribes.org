import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { logActivity } from "@/lib/activity";
import { canEditProjectContent, hasProjectRole, isRealMember, isSiteAdmin, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { getYourTribe } from "@/lib/yourTribe";
import { moveKanbanCard } from "@/lib/kanbanMove";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { cardPhaseFor } from "@/lib/phaseWork";
import { getFieldProvenance, recordAiWrite, type ProvenanceInfo } from "@/lib/fieldProvenance";
import { currentTest, methodStatus } from "@/lib/fieldTestRules";
import { MARKET_SCAN_FIELD_KEYS } from "@/lib/marketScan";
import { safeExternalUrl } from "@/lib/impactReports";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { publishToKanban } from "@/lib/redis";
import { createNotification } from "@/lib/notify";
import { checkProposal } from "@/lib/projectRevisions";
import { DOCUMENT_ENTITIES, DRAFTABLE_ENTITIES, PROPOSABLE_DOCUMENTS, documentPage, fieldKey, maxLengthFor, parseProposableField } from "@/lib/proposableFields";
import { loadDocuments, loadProposableValues } from "@/lib/proposableFieldStore";
import { snapshotImpactModel } from "@/lib/impactModelVersions";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { revisionFieldLabels } from "@/lib/projectRevisionLabels";
import { addFieldComment, FieldCommentError, loadFieldThreads } from "@/lib/fieldComments";
import { nextWork, releaseWork, submitCheck, submitDraft, type HelpError, type HelpResult } from "@/lib/aiHelp";
import { actorRef, type McpActor } from "@/lib/agentKeys";
import { AGENT_CARD_COLUMN, AGENT_PROJECT_WHERE, agentMayWorkIn } from "@/lib/agentKeyRules";
import { proposeAsAgent } from "@/lib/agentRevisions";
import { NOTE_MAX, TEXT_MAX } from "@/lib/aiHelpRules";
import { LEAN_CANVAS_FIELDS, LEAN_CANVAS_STORED_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { MARKET_SCAN_TYPES, HELP_TOOLS, MATERIAL_NOTE, ToolInputError, WRITE_TOOLS, parseReadableDocument, str, toolsFor, visibleProposal } from "@/lib/assistantToolRules";
import { CUSTOMER_MODEL_BLOCKS, LEGACY_LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { htmlToText } from "@/lib/htmlToText";
import { agentUserIds } from "@/lib/aiAgents";
import { getTranslations } from "next-intl/server";
import { createChallengeDraft, createOrganisationDraft } from "@/lib/agentPlatformTools";
import { makeOrganisationVisible, publishChallengeAsAgent } from "@/lib/agentPublishTools";

// What the tools of a member's own assistant do (#590). Every tool acts as
// the member and checks the member's rights exactly as the site does; the
// writes go through the same paths as the pages and are logged in
// AssistantAction. Nothing here starts GoodTribes' own AI, mints tokens or
// moves a card to Done.
//
// An agent key (#635) runs the same tools as one of the agent roles: it may
// work in any project agentMayWorkIn allows instead of the member's own, and
// writes the way the platform's agents do (proposals that replace the agents'
// older ones, cards in the wishlist, no "via assistant" marking, since the
// author is the agent itself).

type Ctx = { actor: McpActor; origin: string };

const isAgent = (ctx: Ctx) => ctx.actor.kind === "agent";


const OPEN_COLUMNS = ["BACKLOG", "TODO", "DOING", "REVIEW"];

const AGENT_GATE = { publishedAt: true, removedAt: true, hiddenAt: true, archivedAt: true, aiMode: true } as const;

async function memberProject(slug: string, ctx: Ctx) {
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, summary: true, description: true, phase: true, contentLocale: true, ...AGENT_GATE },
  });
  if (isAgent(ctx)) {
    if (!project || !agentMayWorkIn(project)) throw new ToolInputError("Projektet finns inte, eller så får agenter inte arbeta i det. Se agent_projects.");
    return project;
  }
  if (!project || project.removedAt || !(await isRealMember(project.id, ctx.actor.userId))) throw new ToolInputError("Projektet finns inte, eller så är du inte medlem i det.");
  return project;
}

async function memberCard(cardId: string, ctx: Ctx) {
  const card = await prisma.kanbanCard.findUnique({
    where: { id: cardId },
    select: { id: true, title: true, column: true, assigneeId: true, source: true, projectSlug: true, project: { select: { id: true, ...AGENT_GATE } } },
  });
  if (isAgent(ctx)) {
    if (!card || !agentMayWorkIn(card.project)) throw new ToolInputError("Kortet finns inte, eller så får agenter inte arbeta i projektet.");
    return card;
  }
  if (!card || card.project.removedAt || !(await isRealMember(card.project.id, ctx.actor.userId))) throw new ToolInputError("Kortet finns inte, eller så är du inte medlem i projektet.");
  return card;
}

async function logAction(ctx: Ctx, tool: string, projectId: string | null, targetId: string | null) {
  const { connectionId, apiKeyId } = actorRef(ctx.actor);
  await prisma.assistantAction.create({ data: { connectionId, apiKeyId, userId: ctx.actor.userId, projectId, tool, targetId } });
  logger.info("assistant action", { tool, connectionId, apiKeyId, agentRole: ctx.actor.kind === "agent" ? ctx.actor.role : null, userId: ctx.actor.userId, projectId, targetId });
}

const projectUrl = (ctx: Ctx, slug: string, path = "") => `${ctx.origin}/projects/${slug}${path}`;

// The projects an agent key may work in (#635), latest activity first.
async function agentProjects(ctx: Ctx, args: Record<string, unknown>) {
  const query = str(args, "query", 100, false);
  const rows = await prisma.project.findMany({
    where: { ...AGENT_PROJECT_WHERE, ...(query ? { title: { contains: query, mode: "insensitive" as const } } : {}) },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { slug: true, title: true, phase: true, summary: true },
  });
  return rows.map((r) => ({ ...r, url: projectUrl(ctx, r.slug) }));
}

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
  const p = await memberProject(str(args, "project", 200)!, ctx);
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
  const [docs, vpProv, imProv, pending, labelOf, threads, wikiPages] = await Promise.all([
    loadDocuments(p.slug),
    getFieldProvenance(p.id, "valueProposition"),
    getFieldProvenance(p.id, "impactModel"),
    prisma.projectRevision.findMany({ where: { projectId: p.id, status: "PENDING" }, orderBy: { createdAt: "asc" }, select: { id: true, field: true, authorId: true, viaAssistant: true } }),
    revisionFieldLabels(p.contentLocale ?? "sv"),
    loadFieldThreads(p.id),
    prisma.wikiPage.findMany({ where: { projectSlug: p.slug, hiddenAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { slug: true, title: true } }),
  ]);
  const provOf: Record<string, Record<string, ProvenanceInfo | undefined>> = { valueProposition: vpProv, impactModel: imProv };
  // Every phase's documents beyond the canvas (#594): what each field holds,
  // so the assistant can propose (suggest_change) or draft (write_draft).
  const documents = DOCUMENT_ENTITIES.filter((e) => e !== "leanCanvas").map((entity) => {
    const row = (docs[entity] ?? {}) as Record<string, unknown>;
    const draftable = (DRAFTABLE_ENTITIES as readonly string[]).includes(entity);
    return {
      document: entity,
      phase: PROPOSABLE_DOCUMENTS[entity].phase,
      url: projectUrl(ctx, p.slug, documentPage(entity)),
      draftable,
      fields: (PROPOSABLE_DOCUMENTS[entity].fields as readonly string[]).map((f) => {
        const value = typeof row[f] === "string" ? (row[f] as string) : "";
        return { field: `${entity}.${f}`, label: labelOf(`${entity}.${f}`), status: statusOf(value, provOf[entity]?.[f], entity in provOf), text: value || null };
      }),
    };
  });
  return {
    note: MATERIAL_NOTE,
    project: { slug: p.slug, title: p.title, summary: p.summary, description: p.description, phase: p.phase, draft: !p.publishedAt, url: projectUrl(ctx, p.slug) },
    canvas: LEAN_CANVAS_FIELDS.map((f) => {
      const value = typeof c[f] === "string" ? (c[f] as string) : "";
      return { block: f, label: labels[`leanCanvas.${f}`] ?? f, status: statusOf(value, provenance[f], true), text: value || null };
    }),
    documents,
    openSuggestions: pending.map((r) => ({ field: r.field, label: labelOf(r.field), mine: r.authorId === ctx.actor.userId, viaAssistant: r.viaAssistant, url: projectUrl(ctx, p.slug, `/changes#r-${r.id}`) })),
    openComments: threads.filter((t) => !t.resolved).map((t) => ({
      id: t.root.id,
      field: t.root.field,
      label: labelOf(t.root.field),
      url: projectUrl(ctx, p.slug, `${documentPage(parseProposableField(t.root.field)?.entity ?? "project")}#c-${t.root.id}`),
      comments: [t.root, ...t.replies].map((c) => ({ author: c.author.name, mine: c.authorId === ctx.actor.userId, viaAssistant: c.viaAssistant, text: c.body, at: c.createdAt.toISOString() })),
    })),
    wikiPages: wikiPages.map((w) => ({ ...w, url: projectUrl(ctx, p.slug, `/wiki/${w.slug}`) })),
    marketScan: scan.map((e) => ({ ...e, confirmed: !!e.confirmedAt, confirmedAt: undefined })),
    marketScanFields: MARKET_SCAN_FIELD_KEYS,
    openCards: cards.map((k) => ({ ...k, mine: k.assignee?.id === ctx.actor.userId, url: projectUrl(ctx, p.slug, `/tasks?card=${k.id}`) })),
  };
}

// The field's status in the assistant's words (Blueprint "Statusregler",
// lib/fieldTestRules.ts): tom, Utkast, Antagande or Testat with its outcome.
// Documents without provenance (the later phases' plans) only say whether
// there is text. An AI draft says so, so an assistant knows nobody stands
// behind it yet.
const OUTCOME_WORD = { SUPPORTS: "stödjer", CONTRADICTS: "motsäger", MIXED: "blandat", INSUFFICIENT: "otillräckligt underlag" } as const;
function statusOf(value: string, info: ProvenanceInfo | undefined, tracked: boolean): string {
  if (!value.trim()) return "tom";
  if (!tracked) return "har text";
  const status = methodStatus(value, info);
  if (status === "tested") return `Testat: ${OUTCOME_WORD[currentTest(value, info)!.outcome]}`;
  if (status === "assumption") return "Antagande";
  return info?.author === "AI" ? "Utkast (AI-utkast)" : "Utkast";
}

// Hela resan (#598): one document in any phase, each field with its text,
// status, the proposals already waiting and the open comment threads, so the
// assistant doesn't propose the same thing twice. Only for real members, as
// on the site; a proposal's text only where /changes would show it.
async function readDocument(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  const document = parseReadableDocument(args.document);
  if (!document) throw new ToolInputError("Okänt dokument. Välj ett av dem i verktygets beskrivning.");
  const locale = p.contentLocale ?? "sv";

  if (document === "wiki") {
    const slug = str(args, "page", 200, false);
    if (!slug) {
      const pages = await prisma.wikiPage.findMany({ where: { projectSlug: p.slug, hiddenAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { slug: true, title: true, updatedAt: true, parent: { select: { slug: true } } } });
      return { note: MATERIAL_NOTE, document, pages: pages.map((w) => ({ slug: w.slug, title: w.title, parent: w.parent?.slug ?? null, updatedAt: w.updatedAt.toISOString(), url: projectUrl(ctx, p.slug, `/wiki/${w.slug}`) })) };
    }
    const page = await prisma.wikiPage.findFirst({ where: { projectSlug: p.slug, slug, hiddenAt: null }, select: { slug: true, title: true, content: true, updatedAt: true } });
    if (!page) throw new ToolInputError("Sidan finns inte. Se pages i read_document med document \"wiki\".");
    return { note: MATERIAL_NOTE, document, page: { slug: page.slug, title: page.title, text: htmlToText(page.content), updatedAt: page.updatedAt.toISOString(), url: projectUrl(ctx, p.slug, `/wiki/${page.slug}`) }, howTo: "Wikisidor tar inte emot förslag eller fältkommentarer här. Lägg ett kort med create_card om något behöver göras." };
  }

  const entity = document === "customerModel" ? "leanCanvas" : document;
  const keys: string[] = document === "customerModel" ? CUSTOMER_MODEL_BLOCKS.map((b) => b.field) : [...PROPOSABLE_DOCUMENTS[entity].fields];
  const fields = keys.map((k) => `${entity}.${k}`);
  const tracked = entity === "leanCanvas" || entity === "valueProposition" || entity === "impactModel";
  const [values, provenance, labelOf, threads, rows, isLead, admin, agents, tDoc, tRev, canvasRow] = await Promise.all([
    loadProposableValues(p.id),
    entity === "leanCanvas" || entity === "valueProposition" || entity === "impactModel" ? getFieldProvenance(p.id, entity) : Promise.resolve({} as Record<string, ProvenanceInfo | undefined>),
    revisionFieldLabels(locale),
    entity === "project" ? Promise.resolve([]) : loadFieldThreads(p.id, entity),
    prisma.projectRevision.findMany({
      where: { projectId: p.id, status: "PENDING", field: { in: fields } },
      orderBy: { createdAt: "asc" },
      select: { id: true, field: true, authorId: true, proposedValue: true, viaAssistant: true, createdAt: true, author: { select: { name: true } } },
    }),
    hasProjectRole(p.id, ctx.actor.userId, PROJECT_LEAD_ROLES),
    isSiteAdmin(ctx.actor.userId),
    agentUserIds(),
    getTranslations({ locale, namespace: "ProposableFields" }),
    getTranslations({ locale, namespace: "ProjectRevisions" }),
    entity === "leanCanvas" ? prisma.leanCanvas.findUnique({ where: { projectSlug: p.slug } }) : Promise.resolve(null),
  ]);
  const seeAll = isLead || admin;
  const label = document === "project" ? tRev("projectTexts") : document === "customerModel" ? "Kundmodell" : tDoc(`document.${document}` as Parameters<typeof tDoc>[0]);
  const page = document === "customerModel" ? "/customer-model" : documentPage(entity);
  const legacyRow = (canvasRow ?? {}) as Record<string, unknown>;
  const legacy = document === "leanCanvas"
    ? LEGACY_LEAN_CANVAS_FIELDS.flatMap((f) => (typeof legacyRow[f] === "string" && (legacyRow[f] as string).trim() ? [{ field: f, text: legacyRow[f] as string }] : []))
    : [];

  return {
    note: MATERIAL_NOTE,
    document,
    label,
    phase: entity === "project" ? null : PROPOSABLE_DOCUMENTS[entity].phase,
    url: projectUrl(ctx, p.slug, page),
    draftable: (DRAFTABLE_ENTITIES as readonly string[]).includes(entity),
    fields: fields.map((field) => {
      const value = values(field) ?? "";
      return {
        field,
        label: labelOf(field),
        status: statusOf(value, provenance[field.slice(entity.length + 1)], tracked),
        text: value || null,
        openSuggestions: rows.filter((r) => r.field === field).map((r) => ({
          id: r.id,
          by: r.author.name,
          mine: r.authorId === ctx.actor.userId,
          byAgent: agents.has(r.authorId),
          viaAssistant: r.viaAssistant,
          at: r.createdAt.toISOString(),
          proposedText: visibleProposal(r, ctx.actor.userId, seeAll),
          url: projectUrl(ctx, p.slug, `/changes#r-${r.id}`),
        })),
        openComments: threads.filter((t) => !t.resolved && t.root.field === field).map((t) => ({
          id: t.root.id,
          url: projectUrl(ctx, p.slug, `${page}#c-${t.root.id}`),
          comments: [t.root, ...t.replies].map((c) => ({ author: c.author.name, mine: c.authorId === ctx.actor.userId, viaAssistant: c.viaAssistant, text: c.body, at: c.createdAt.toISOString() })),
        })),
      };
    }),
    ...(legacy.length ? { legacy: { note: "Text från den gamla Lean Canvas. Den visas bara och kan inte ändras.", fields: legacy } } : {}),
    howTo:
      entity === "project"
        ? "Föreslå en ändring med suggest_change. Kommentarer på projektets egna texter görs inte här."
        : "Föreslå en ändring med suggest_change, skriv i ett tomt fält med write_draft (där draftable är true) och kommentera med comment_on_field. Svara i en tråd med dess id.",
  };
}

async function createCard(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  const title = str(args, "title", 200)!;
  const description = str(args, "description", 4000, false);
  // A member's assistant puts it in Att göra; an agent's waits in the wishlist.
  const column = isAgent(ctx) ? AGENT_CARD_COLUMN : "TODO";
  const max = await prisma.kanbanCard.aggregate({ where: { projectSlug: p.slug, column }, _max: { order: true } });
  const card = await prisma.kanbanCard.create({
    data: {
      projectSlug: p.slug, title, description: description ?? null, column, order: (max._max.order ?? -1) + 1,
      createdById: ctx.actor.userId, category: CATEGORY_ORDER[0], phase: cardPhaseFor(p.phase), viaAssistantUserId: isAgent(ctx) ? null : ctx.actor.userId,
    },
  });
  await logActivity(p.id, ctx.actor.userId, "task_created", { title: card.title, cardId: card.id, description: card.description, viaAssistant: !isAgent(ctx) });
  await logAction(ctx, "create_card", p.id, card.id);
  const broadcastCard = await prisma.kanbanCard.findUnique({
    where: { id: card.id },
    include: { assignee: { select: { id: true, name: true, image: true } }, createdBy: { select: { name: true, image: true } }, subtasks: { orderBy: { order: "asc" } } },
  });
  publishToKanban(p.slug, { action: "created", card: broadcastCard });
  return { created: { id: card.id, title: card.title, column, url: projectUrl(ctx, p.slug, `/tasks?card=${card.id}`) } };
}

async function submitCardForReview(ctx: Ctx, args: Record<string, unknown>) {
  const card = await memberCard(str(args, "card_id", 100)!, ctx);
  if (card.assigneeId !== ctx.actor.userId) throw new ToolInputError("Du kan bara skicka kort du själv är ansvarig för till Granska.");
  if (card.column === "REVIEW" || card.column === "DONE") throw new ToolInputError(`Kortet ligger redan i ${card.column === "DONE" ? "Klar" : "Granska"}.`);
  // Marked first, so whoever is moving it can't approve their own
  // assistant's work (kanbanMove.ts).
  await prisma.kanbanCard.update({ where: { id: card.id }, data: { viaAssistantUserId: ctx.actor.userId } });
  const res = await moveKanbanCard(card.id, "REVIEW", ctx.actor.userId);
  if (res && "error" in res && res.error) throw new ToolInputError(String(res.error));
  await logAction(ctx, "submit_card_for_review", card.project.id, card.id);
  return { submitted: { id: card.id, title: card.title, column: "REVIEW", note: "En annan ledare godkänner kortet, eller du själv om du leder projektet ensam. Först då betalas tokens." } };
}

async function commentOnCard(ctx: Ctx, args: Record<string, unknown>) {
  const card = await memberCard(str(args, "card_id", 100)!, ctx);
  const text = str(args, "text", 4000)!;
  const comment = await prisma.kanbanCardComment.create({ data: { cardId: card.id, authorId: ctx.actor.userId, body: text, viaAssistant: !isAgent(ctx) } });
  await logAction(ctx, "comment_on_card", card.project.id, comment.id);
  return { commented: { cardId: card.id, commentId: comment.id } };
}

// An assistant's draft in an empty field of a document with provenance
// (canvas, value proposition, impact model): an Utkast until someone in the
// team confirms it. Text the team has written is never touched (#590, #594).
async function writeDraft(ctx: Ctx, args: Record<string, unknown>, fieldArg?: string) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  const target = parseProposableField(fieldArg ?? str(args, "field", 80)!);
  if (!target || !(DRAFTABLE_ENTITIES as readonly string[]).includes(target.entity)) {
    throw new ToolInputError("Utkast går att skriva i canvasen, värdeerbjudandet och impactmodellen. Använd suggest_change för andra fält.");
  }
  const entity = target.entity as (typeof DRAFTABLE_ENTITIES)[number];
  if (!isAgent(ctx) && !(await canEditProjectContent(p.id, ctx.actor.userId))) throw new ToolInputError("Du får inte ändra det här dokumentet i projektet.");
  const text = str(args, "text", 4000)!;
  if (text.length > maxLengthFor(target)) throw new ToolInputError(`Texten är för lång (högst ${maxLengthFor(target)} tecken).`);
  const field = fieldKey(target);
  const current = (await loadProposableValues(p.id))(field);
  if (current?.trim()) return { kept: field, note: "Fältet har redan text och lämnades orört. Föreslå ändringen med suggest_change i stället." };
  const data = { [target.key]: text, updatedById: ctx.actor.userId };
  const where = { projectSlug: p.slug };
  if (entity === "leanCanvas") {
    const canvas = await prisma.leanCanvas.upsert({ where, create: { projectSlug: p.slug, ...data }, update: data });
    await prisma.leanCanvasVersion.create({ data: { projectSlug: p.slug, savedById: ctx.actor.userId, ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, canvas[f]])) } });
  } else if (entity === "valueProposition") {
    const canvas = await prisma.valueProposition.upsert({ where, create: { projectSlug: p.slug, ...data }, update: data });
    await prisma.valuePropositionVersion.create({ data: { projectSlug: p.slug, savedById: ctx.actor.userId, ...Object.fromEntries(VALUE_PROPOSITION_FIELDS.map((f) => [f, canvas[f]])) } });
  } else {
    await prisma.impactModel.upsert({ where, create: { projectSlug: p.slug, ...data }, update: data });
    await snapshotImpactModel(prisma, p.slug, ctx.actor.userId);
  }
  // An assistant's text is a draft, like GoodTribes' own.
  await recordAiWrite(prisma, { projectId: p.id, entity, field: target.key, status: "ANTAR" });
  await logAction(ctx, "write_draft", p.id, field);
  return { written: field, status: "Utkast", url: projectUrl(ctx, p.slug, documentPage(entity)) };
}

// A proposed change to any project text (#592, #594): an ordinary "Föreslå
// en ändring" (#290) by the member, marked viaAssistant. A lead accepts or
// declines it on /changes; nothing is written to the document here.
const ASSISTANT_PENDING_PER_PROJECT = 10;

async function suggestChange(ctx: Ctx, args: Record<string, unknown>, fieldArg?: string) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  const target = parseProposableField(fieldArg ?? str(args, "field", 80)!);
  if (!target || (target.entity === "project" && target.key === "description")) throw new ToolInputError("Okänt fält. Se documents i read_project.");
  const field = fieldKey(target);
  const current = (await loadProposableValues(p.id))(field);
  const check = checkProposal(target, str(args, "text", 20_000)!, current);
  if (!check.ok) throw new ToolInputError(check.error === "unchanged" ? "Förslaget är samma som texten som redan står där." : check.error === "too_long" ? `Texten är för lång (högst ${maxLengthFor(target)} tecken).` : "Texten är tom.");
  const reason = str(args, "reason", 1000)!;
  if (isAgent(ctx)) {
    // As the platform's own agents (#596): replaces the agents' older proposal.
    const revision = await proposeAsAgent({ projectId: p.id, field, authorId: ctx.actor.userId, baseValue: current, proposedValue: check.value, reason });
    await logAction(ctx, "suggest_change", p.id, revision.id);
    return { suggested: field, note: "Fältet är oförändrat. En ledare använder eller avvisar förslaget i rutan vid fältet eller på /changes.", url: projectUrl(ctx, p.slug, `/changes#r-${revision.id}`) };
  }
  const open = await prisma.projectRevision.findMany({ where: { projectId: p.id, authorId: ctx.actor.userId, status: "PENDING" }, select: { field: true } });
  if (open.some((r) => r.field === field)) throw new ToolInputError("Det finns redan ett öppet förslag från dig för det här fältet. Vänta tills en ledare har svarat på det.");
  if (open.length >= ASSISTANT_PENDING_PER_PROJECT) throw new ToolInputError(`Du har redan ${open.length} öppna förslag i projektet. Vänta tills ledarna har svarat på några.`);
  const revision = await prisma.projectRevision.create({
    data: { projectId: p.id, authorId: ctx.actor.userId, field, baseValue: current, proposedValue: check.value, reason, viaAssistant: true },
  });
  const [leads, author, label] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId: p.id, role: { in: PROJECT_LEAD_ROLES }, userId: { not: ctx.actor.userId } }, select: { userId: true } }),
    prisma.user.findUnique({ where: { id: ctx.actor.userId }, select: { name: true } }),
    revisionFieldLabels("sv"),
  ]);
  await Promise.all(leads.map((m) => createNotification({
    userId: m.userId,
    type: "project_revision",
    title: `${author?.name ?? "En medlem"} föreslår en ändring i ${label(field)} i ${p.title} (via assistent)`,
    body: reason,
    url: `/projects/${p.slug}/changes#r-${revision.id}`,
  })));
  await logAction(ctx, "suggest_change", p.id, revision.id);
  return {
    suggested: field,
    note: "Fältet är oförändrat. En ledare använder eller avvisar förslaget. Godkänner du det själv betalas inga tokens för det.",
    url: projectUrl(ctx, p.slug, `/changes#r-${revision.id}`),
  };
}

// A comment on a field (#595), marked viaAssistant: never a change to the text.
async function commentOnField(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  try {
    const comment = await addFieldComment({ project: p, field: str(args, "field", 80)!, body: str(args, "text", 4000)!, authorId: ctx.actor.userId, parentId: str(args, "reply_to", 100, false) ?? null, viaAssistant: !isAgent(ctx), accessChecked: isAgent(ctx) });
    await logAction(ctx, "comment_on_field", p.id, comment.id);
    const thread = comment.parentId ?? comment.id;
    return { commented: comment.field, thread, url: projectUrl(ctx, p.slug, `${documentPage(parseProposableField(comment.field)?.entity ?? "project")}#c-${thread}`) };
  } catch (e) {
    if (!(e instanceof FieldCommentError)) throw e;
    throw new ToolInputError(e.code === "invalid" ? "Okänt fält. Se documents i read_project." : e.code === "not_found" ? "Tråden finns inte för det fältet. Se openComments i read_project." : e.code === "not_allowed" ? "Du får inte kommentera i det här projektet." : "Texten är tom eller för lång.");
  }
}

const canvasField = (args: Record<string, unknown>) => `leanCanvas.${str(args, "block", 60)!}`;

async function saveMarketScanFindings(ctx: Ctx, args: Record<string, unknown>) {
  const p = await memberProject(str(args, "project", 200)!, ctx);
  if (!isAgent(ctx) && !(await canEditProjectContent(p.id, ctx.actor.userId))) throw new ToolInputError("Du får inte ändra omvärldsbevakningen i det här projektet.");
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
      createdById: ctx.actor.userId, viaAssistant: !isAgent(ctx),
    };
  });
  await prisma.marketScanEntry.createMany({ data: rows });
  await logAction(ctx, "save_market_scan_findings", p.id, String(rows.length));
  return { saved: rows.length, note: "Fynden står som obekräftade tills någon i teamet markerar dem ✓ Stämmer.", url: projectUrl(ctx, p.slug, "/ide?step=market_scan_partners") };
}

// "Hjälp till med din AI" (#1071). A HELP connection reaches nothing else.
const HELP_WHY: Record<HelpError, string> = {
  off: "Funktionen är avstängd just nu.",
  gone: "Uppgiften finns inte längre.",
  not_allowed: "Medlemmen får inte hjälpa till med uppgiften.",
  invalid: "Något saknas eller är för långt. draft kräver text. check kräver checked, och changes när texten är ändrad.",
  links: "Länkarna gick inte att läsa.",
  busy: "Medlemmen har redan en uppgift.",
  waiting: "Det finns redan en fråga som väntar.",
  taken: "Någon annan har uppgiften nu.",
  changed: "Uppgiften har ändrats, är redan inlämnad eller har gått till någon annan. Hämta den igen med next_work.",
};
function helpOk(res: HelpResult) {
  if ("error" in res) throw new ToolInputError(HELP_WHY[res.error]);
}

async function getWork(ctx: Ctx) {
  const work = await nextWork(ctx.actor.userId);
  return work ? { ...work, note: MATERIAL_NOTE } : { task: null, note: "Medlemmen har inte tackat ja till någon uppgift. Be medlemmen välja en på GoodTribes, under Mitt GoodTribes → Kopplingar." };
}

// The task exactly as next_work gave it.
function whichWork(args: Record<string, unknown>) {
  const task = str(args, "task", 100)!;
  const { version, kind } = args;
  if (typeof version !== "number" || !Number.isInteger(version)) throw new ToolInputError("version saknas");
  if (kind !== "draft" && kind !== "check") throw new ToolInputError("kind ska vara draft eller check");
  return { task, version, kind: kind as "draft" | "check" };
}

async function submitWork(ctx: Ctx, args: Record<string, unknown>) {
  const { task, version, kind } = whichWork(args);
  const text = str(args, "text", TEXT_MAX, kind === "draft");
  const note = (key: string, required = false) => str(args, key, NOTE_MAX, required);
  helpOk(kind === "draft"
    ? await submitDraft(task, ctx.actor.userId, version, { text: text!, uncertain: note("uncertain") })
    : await submitCheck(task, ctx.actor.userId, version, { text, checked: note("checked", true)!, changes: note("changes"), disagreement: note("disagreement") }));
  await logAction(ctx, "submit_work", null, task);
  return { ok: true, note: kind === "draft" ? "Medlemmen läser utkastet på GoodTribes och skickar det själv." : "Klart. Den som skrev utkastet ser vad du kom fram till." };
}

async function giveBackWork(ctx: Ctx, args: Record<string, unknown>) {
  const { task, version, kind } = whichWork(args);
  helpOk(await releaseWork(task, ctx.actor.userId, version, { step: kind }));
  await logAction(ctx, "release_work", null, task);
  return { ok: true, note: "Uppgiften är ledig igen." };
}

const HELP_HANDLERS: Record<string, (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown>> = {
  next_work: (ctx) => getWork(ctx),
  submit_work: submitWork,
  release_work: giveBackWork,
};

const HANDLERS: Record<string, (ctx: Ctx, args: Record<string, unknown>) => Promise<unknown>> = {
  agent_projects: agentProjects,
  my_projects: (ctx) => myProjects(ctx),
  my_todo: (ctx) => myTodo(ctx),
  read_project: readProject,
  read_document: readDocument,
  create_card: createCard,
  submit_card_for_review: submitCardForReview,
  comment_on_card: commentOnCard,
  comment_on_field: commentOnField,
  write_draft: (ctx, args) => writeDraft(ctx, args),
  suggest_change: (ctx, args) => suggestChange(ctx, args),
  // The first names (#590, #592), kept so connected assistants keep working.
  write_canvas_block: (ctx, args) => writeDraft(ctx, args, canvasField(args)),
  suggest_canvas_change: (ctx, args) => suggestChange(ctx, args, canvasField(args)),
  save_market_scan_findings: saveMarketScanFindings,
  // Agentmandat steg 1 (#703): only the communicator's key gets these.
  create_organisation: (ctx, args) => createOrganisationDraft(ctx, args, logAction),
  create_challenge: (ctx, args) => createChallengeDraft(ctx, args, logAction),
  // Steg 3 (#705): published at once, undoable on /site-admin/agent-actions.
  make_organisation_visible: (ctx, args) => makeOrganisationVisible(ctx, args, logAction),
  publish_challenge: (ctx, args) => publishChallengeAsAgent(ctx, args, logAction),
};

export async function runAssistantTool(ctx: Ctx, name: string, args: Record<string, unknown>): Promise<{ text: string; isError?: boolean }> {
  // Two separate worlds: a HELP connection has its three tools and no others.
  const helping = ctx.actor.scope === "HELP";
  const handler = helping ? HELP_HANDLERS[name] : HANDLERS[name];
  if (helping ? !handler || !HELP_TOOLS.some((t) => t.name === name) : !handler || !toolsFor("SUGGEST", ctx.actor.kind, ctx.actor.kind === "agent" ? ctx.actor.role : undefined).some((t) => t.name === name)) return { text: `Okänt verktyg: ${name}`, isError: true };
  if (!helping && WRITE_TOOLS.has(name) && ctx.actor.scope !== "SUGGEST") return { text: "Kopplingen får bara läsa. Medlemmen kan ändra det under Mitt GoodTribes → Kopplingar.", isError: true };
  try {
    return { text: JSON.stringify(await handler(ctx, args)) };
  } catch (e) {
    if (e instanceof ToolInputError) return { text: e.message, isError: true };
    logger.error("assistant tool failed", { tool: name, ...actorRef(ctx.actor), error: e instanceof Error ? e.message : String(e) });
    return { text: "Något gick fel hos GoodTribes. Försök igen senare.", isError: true };
  }
}
