import { prisma } from "@/lib/prisma";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { canViewDraft, PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { wrapUntrusted } from "@/lib/untrusted";

// Coachens läsverktyg (#402). The coach looks things up itself instead of
// asking the person to paste what's already on the site. Each tool reads
// exactly what the person could see on the page — drafts only for members,
// offers and waiting questions only for leads — and never chats, DMs, other
// people's coach conversations, e-mail addresses, suggestions, review-council
// cases or per-person money. Everything people wrote goes back wrapped as
// material (#291), never as instructions.

export type CoachViewer = { userId: string; isAdmin: boolean };

const MAX_FIELD = 1200;
const MAX_RESULT = 14_000;

const clip = (s: string | null | undefined, n = MAX_FIELD) => {
  const t = (s ?? "").trim();
  return t.length > n ? `${t.slice(0, n)} …` : t;
};
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
const lines = (title: string, rows: string[]) => (rows.length ? `${title}:\n${rows.join("\n")}` : null);

const NOT_FOUND = "Hittades inte, eller så får personen inte se det.";

export const COACH_READ_TOOLS = [
  {
    name: "read_project",
    description:
      "Läs ett projekt på GoodTribes: beskrivning, fas och checklista, Social Lean Canvas, impactmodell, omvärldsbevakningens slutsats, öppna och nyligen klara uppgifter, beslut, team, uppdateringar, FAQ, resursbehov, insamling och verifierad impact. Använd det innan du ger råd om ett projekt.",
    input_schema: {
      type: "object" as const,
      properties: { slug: { type: "string", description: "Projektets slug, till exempel 'infos-datordonation' (står i adressen /projects/<slug>)." } },
      required: ["slug"],
    },
  },
  {
    name: "read_page",
    description: "Läs innehållet på en sida på sajten, till exempel sidan personen står på: ett projekt, en idé, en utmaning, en utlysning, en medlem eller en sidtext.",
    input_schema: {
      type: "object" as const,
      properties: { path: { type: "string", description: "Sidans sökväg, till exempel /sv/ideas/abc123." } },
      required: ["path"],
    },
  },
  {
    name: "search_site",
    description: "Sök bland det som är publikt på GoodTribes: projekt, idéer, utmaningar, utlysningar och medlemmar med synlig profil. Bra för att hitta liknande projekt, någon som kan hjälpa eller pengar att söka.",
    input_schema: {
      type: "object" as const,
      properties: { query: { type: "string", description: "Ett eller några sökord." } },
      required: ["query"],
    },
  },
  {
    name: "read_platform",
    description: "Bara för site-admins: en översikt av hela sajten (projekt per fas, utkast, idéer, medlemmar, vad som väntar på granskning, öppna utlysningar).",
    input_schema: { type: "object" as const, properties: {} },
  },
];

export const COACH_READ_TOOL_NAMES = new Set(COACH_READ_TOOLS.map((t) => t.name));

export async function coachViewer(userId: string): Promise<CoachViewer> {
  return { userId, isAdmin: await isSiteAdmin(userId) };
}

// Runs one tool call and returns the text for its tool_result.
export async function runCoachTool(name: string, input: unknown, viewer: CoachViewer): Promise<string> {
  const o = (input ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, 200) : "");
  let out: string;
  switch (name) {
    case "read_project":
      out = await readProject(str("slug"), viewer);
      break;
    case "read_page":
      out = await readPage(str("path"), viewer);
      break;
    case "search_site":
      out = await searchSite(str("query"));
      break;
    case "read_platform":
      out = viewer.isAdmin ? await readPlatform() : "Bara site-admins kan se översikten.";
      break;
    default:
      out = "Okänt verktyg.";
  }
  return out.length > MAX_RESULT ? `${out.slice(0, MAX_RESULT)}\n…(avkortat)` : out;
}

// ── read_project ────────────────────────────────────────────────────────────

const CANVAS_LABELS: Record<string, string> = {
  purpose: "Syfte",
  impact: "Impact",
  jobsToBeDone: "Behov (jobs to be done)",
  solution: "Lösning",
  keyMetrics: "Nyckeltal",
  uniqueValueProposition: "Unikt värdeerbjudande",
  unfairAdvantage: "Orättvis fördel",
  channels: "Kanaler",
  customerSegments: "Målgrupper",
  costStructure: "Kostnader",
  revenueStreams: "Intäkter",
  earlyAdopters: "Tidiga användare",
  alternatives: "Befintliga alternativ",
  problem: "Problem (gamla canvasen)",
  concept: "Koncept (gamla canvasen)",
};
const IMPACT_LABELS: Record<string, string> = {
  issue: "Problemet",
  participants: "Deltagare",
  activities: "Aktiviteter",
  shortTermOutcomes: "Effekter på kort sikt",
  mediumTermOutcomes: "Effekter på medellång sikt",
  longTermOutcomes: "Effekter på lång sikt",
};
const ROLE: Record<string, string> = { FOUNDER: "grundare", ADMIN: "ledare", MEMBER: "medskapare", FOLLOWER: "följare" };
const COLUMN: Record<string, string> = { BACKLOG: "önskelista", TODO: "att göra", DOING: "pågår", REVIEW: "granskas", DONE: "klar" };

// Whether this person may read the project at all, and as what.
export async function projectAccess(project: { id: string; publishedAt: Date | null; hiddenAt: Date | null }, viewer: CoachViewer) {
  const role = await getProjectRole(project.id, viewer.userId);
  const visible = (project.publishedAt && !project.hiddenAt) || viewer.isAdmin || (await canViewDraft(project.id, viewer.userId));
  return { visible: !!visible, role, isLead: isLeadRole(role) || viewer.isAdmin, isMember: !!role && role !== "FOLLOWER" };
}

export async function readProject(slug: string, viewer: CoachViewer): Promise<string> {
  if (!slug) return NOT_FOUND;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, summary: true, description: true, phase: true, legalType: true, sdgGoals: true, publishedAt: true, hiddenAt: true, createdAt: true },
  });
  if (!project) return NOT_FOUND;
  const access = await projectAccess(project, viewer);
  if (!access.visible) return NOT_FOUND;

  const [canvas, impactModel, scan, checklist, openCards, doneCards, decisions, members, posts, faqs, needs, reports, campaign] = await Promise.all([
    prisma.leanCanvas.findUnique({ where: { projectSlug: slug } }),
    prisma.impactModel.findUnique({ where: { projectSlug: slug } }),
    prisma.marketScanConclusion.findUnique({ where: { projectSlug: slug } }),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    prisma.kanbanCard.findMany({
      // The board's open columns (TODO/DOING/REVIEW — this said IN_PROGRESS
      // before #385, so cards being worked on never showed).
      where: { projectSlug: slug, column: { in: ["TODO", "DOING", "REVIEW"] } },
      orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
      take: 25,
      select: { id: true, title: true, column: true, phase: true, stepKey: true, dueDate: true, assigneeId: true, openToPublic: true },
    }),
    prisma.kanbanCard.findMany({ where: { projectSlug: slug, column: "DONE" }, orderBy: { updatedAt: "desc" }, take: 10, select: { title: true, updatedAt: true } }),
    prisma.projectDecision.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { title: true, why: true, createdAt: true, decidedBy: { select: { name: true } }, reactions: { select: { kind: true, answeredAt: true } } },
    }),
    prisma.projectMember.findMany({ where: { projectId: project.id, role: { not: "FOLLOWER" } }, orderBy: { joinedAt: "asc" }, select: { role: true, userId: true, user: { select: { name: true } } } }),
    prisma.blogPost.findMany({ where: { projectSlug: slug }, orderBy: { createdAt: "desc" }, take: 3, select: { title: true, body: true, createdAt: true } }),
    prisma.projectFaq.findMany({ where: { projectId: project.id, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], take: 10, select: { question: true, answer: true } }),
    prisma.projectResourceNeed.findMany({ where: { projectId: project.id, fulfilledAt: null }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { title: true, detail: true, when: true, _count: { select: { offers: true } } } }),
    prisma.impactReport.findMany({
      where: { projectId: project.id, verifiedAt: { not: null }, rejectedAt: null },
      orderBy: { periodEnd: "desc" },
      take: 10,
      select: { kind: true, metricDescription: true, metricValue: true, metricUnit: true, valueQualifier: true, isCumulative: true, periodStart: true, periodEnd: true },
    }),
    prisma.fundingCampaign.findUnique({ where: { projectId: project.id }, select: { title: true, goal: true, currency: true, status: true, deadline: true, pledges: { select: { amount: true } } } }),
  ]);
  const names = new Map(members.map((m) => [m.userId, m.user.name ?? "någon"]));

  const canvasRows = canvas ? Object.entries(CANVAS_LABELS).flatMap(([k, label]) => {
    const v = (canvas as unknown as Record<string, string | null>)[k];
    return v?.trim() ? [`- ${label}: ${clip(v, 600)}`] : [];
  }) : [];
  const impactRows = impactModel ? Object.entries(IMPACT_LABELS).flatMap(([k, label]) => {
    const v = (impactModel as unknown as Record<string, string | null>)[k];
    return v?.trim() ? [`- ${label}: ${clip(v, 600)}`] : [];
  }) : [];
  const raised = campaign?.pledges.reduce((n, p) => n + p.amount, 0) ?? 0;

  const parts = [
    `Projekt: ${project.title} (/projects/${project.slug})`,
    `Fas: ${project.phase}. Juridisk form: ${project.legalType ?? "ej vald"}. ${project.publishedAt ? `Publicerat ${day(project.publishedAt)}` : "Opublicerat utkast"}${project.hiddenAt ? ", dolt av en site-admin" : ""}. Startat ${day(project.createdAt)}.`,
    `Personens roll: ${access.role ? ROLE[access.role] ?? access.role : "inte med i projektet"}${viewer.isAdmin ? " (site-admin)" : ""}.`,
    project.sdgGoals.length ? `Globala mål: ${project.sdgGoals.join(", ")}` : null,
    project.summary ? `Sammanfattning: ${clip(project.summary, 400)}` : null,
    project.description ? `Beskrivning: ${clip(project.description, 2500)}` : null,
    checklist.length ? `Avbockade steg: ${checklist.map((c) => c.itemKey).join(", ")}` : "Avbockade steg: inga",
    lines("Social Lean Canvas", canvasRows),
    lines("Impactmodell", impactRows),
    scan && (scan.strengths || scan.gap || scan.firstContacts)
      ? `Omvärldsbevakningens slutsats${scan.createdByAi ? " (utkast, inte bekräftat av teamet)" : ""}:\n- Styrkor: ${clip(scan.strengths, 400)}\n- Lucka: ${clip(scan.gap, 400)}\n- Första kontakter: ${clip(scan.firstContacts, 400)}`
      : null,
    lines(
      "Öppna uppgifter",
      openCards.map((c) => `- ${c.title} (${COLUMN[c.column] ?? c.column}${c.phase ? `, fas ${c.phase}` : ""}${c.stepKey ? `, steg ${c.stepKey}` : ""}${c.dueDate ? `, senast ${day(c.dueDate)}` : ""}${c.assigneeId === viewer.userId ? ", personens eget" : c.assigneeId ? `, ${names.get(c.assigneeId) ?? "tagen"}` : ", ledig"}${c.openToPublic ? ", öppen för alla" : ""}) [kort:${c.id}]`),
    ) ?? "Öppna uppgifter: inga",
    lines("Senast klara", doneCards.map((c) => `- ${c.title} (${day(c.updatedAt)})`)),
    lines(
      "Beslut",
      decisions.map((d) => {
        const open = d.reactions.filter((r) => (r.kind === "QUESTION" || r.kind === "OBJECTION") && !r.answeredAt).length;
        return `- ${day(d.createdAt)} ${d.title}${d.why ? ` – ${clip(d.why, 300)}` : ""} (av ${d.decidedBy.name ?? "någon"}${open ? `, ${open} obesvarade frågor/invändningar` : ""})`;
      }),
    ),
    lines("Team", members.map((m) => `- ${m.user.name ?? "någon"} (${ROLE[m.role] ?? m.role})`)),
    lines("Senaste uppdateringar", posts.map((p) => `- ${day(p.createdAt)} ${p.title}: ${clip(p.body, 500)}`)),
    lines("FAQ", faqs.map((f) => `- F: ${clip(f.question, 200)}\n  S: ${clip(f.answer, 400)}`)),
    lines("Resursbehov", needs.map((n) => `- ${n.title}${n.when ? ` (${n.when})` : ""}${n.detail ? `: ${clip(n.detail, 300)}` : ""}${access.isLead ? `, ${n._count.offers} ${n._count.offers === 1 ? "erbjudande" : "erbjudanden"}` : ""}`)),
    campaign ? `Insamling: ${campaign.title}, ${raised} av ${campaign.goal} ${campaign.currency} (${campaign.status}${campaign.deadline ? `, slutar ${day(campaign.deadline)}` : ""})` : null,
    lines(
      "Verifierad impact (som rapporterat, summera aldrig)",
      reports.map((r) => `- ${r.kind === "SUPPORT_RECEIVED" ? "Stöd mottaget: " : ""}${r.valueQualifier === "AT_LEAST" ? "minst " : r.valueQualifier === "APPROXIMATE" ? "cirka " : ""}${r.metricValue} ${r.metricUnit ?? ""} ${r.metricDescription}${r.isCumulative ? " (totalt sedan start)" : ""}${r.periodEnd ? ` (${day(r.periodStart)}–${day(r.periodEnd)})` : ""}`),
    ),
  ].filter(Boolean);
  return wrapUntrusted(`projektet ${project.title}`, parts.join("\n\n"));
}

// ── read_page ───────────────────────────────────────────────────────────────

const SITE_PAGE_SLUGS = new Set(["about", "privacy", "terms", "code-of-conduct"]);

export function parsePagePath(path: string): { kind: string; id: string } | null {
  const p = path.trim().split(/[?#]/)[0].replace(/^\/(sv|en)(?=\/|$)/, "") || "/";
  if (!/^\/[\w\-/.%]*$/.test(p)) return null;
  const seg = p.split("/").filter(Boolean);
  if (seg[0] === "projects" && seg[1] && seg[1] !== "new") return { kind: "project", id: seg[1] };
  if (seg[0] === "ideas" && seg[1] && seg[1] !== "new") return { kind: "idea", id: seg[1] };
  if (seg[0] === "challenges" && seg[1]) return { kind: "challenge", id: seg[1] };
  if (seg[0] === "utlysningar" && seg[1]) return { kind: "call", id: seg[1] };
  if (seg[0] === "members" && seg[1]) return { kind: "member", id: seg[1] };
  if (seg[0] === "pages" && seg[1]) return { kind: "sitePage", id: seg[1] };
  if (seg.length === 1 && SITE_PAGE_SLUGS.has(seg[0])) return { kind: "sitePage", id: seg[0] };
  return null;
}

export async function readPage(path: string, viewer: CoachViewer): Promise<string> {
  const target = parsePagePath(path);
  if (!target) return "Den sidan kan inte läsas. Fråga personen vad hen ser.";
  switch (target.kind) {
    case "project":
      return readProject(target.id, viewer);
    case "idea": {
      const idea = await prisma.idea.findUnique({
        where: { id: target.id },
        select: { title: true, description: true, status: true, hiddenAt: true, authorId: true, createdAt: true, sdgGoals: true, author: { select: { name: true } }, _count: { select: { votes: true } } },
      });
      if (!idea || idea.hiddenAt || (idea.status === "draft" && idea.authorId !== viewer.userId && !viewer.isAdmin)) return NOT_FOUND;
      return wrapUntrusted(`idén ${idea.title}`, [`Idé: ${idea.title} (av ${idea.author.name ?? "någon"}, ${day(idea.createdAt)}, status ${idea.status}, ${idea._count.votes} röster)`, idea.sdgGoals.length ? `Globala mål: ${idea.sdgGoals.join(", ")}` : null, clip(idea.description, 3000)].filter(Boolean).join("\n"));
    }
    case "challenge": {
      const c = await prisma.challenge.findUnique({ where: { slug: target.id }, select: { title: true, description: true, closesAt: true, publishedAt: true, organisation: { select: { name: true } } } });
      if (!c || (!c.publishedAt && !viewer.isAdmin)) return NOT_FOUND;
      return wrapUntrusted(`utmaningen ${c.title}`, `Utmaning från ${c.organisation.name}: ${c.title} (stänger ${day(c.closesAt)})\n${clip(c.description, 3000)}`);
    }
    case "call": {
      const c = await prisma.fundingCall.findUnique({ where: { slug: target.id }, select: { title: true, summary: true, amountText: true, deadline: true, status: true } });
      if (!c || (c.status === "DRAFT" && !viewer.isAdmin)) return NOT_FOUND;
      return wrapUntrusted(`utlysningen ${c.title}`, `Utlysning: ${c.title} (${c.status === "CLOSED" ? "stängd" : c.deadline ? `sista dag ${day(c.deadline)}` : "löpande"})${c.amountText ? `\nBelopp: ${clip(c.amountText, 300)}` : ""}\n${clip(c.summary, 3000)}`);
    }
    case "member": {
      const u = await prisma.user.findUnique({ where: { id: target.id }, select: { name: true, bio: true, country: true, showProfile: true, skills: { select: { skill: { select: { name: true } } }, take: 10 } } });
      if (!u || (!u.showProfile && target.id !== viewer.userId)) return NOT_FOUND;
      return wrapUntrusted(`profilen för ${u.name ?? "en medlem"}`, `Medlem: ${u.name ?? "(inget namn)"}${u.country ? `, ${u.country}` : ""}\nKompetenser: ${u.skills.map((s) => s.skill.name).join(", ") || "(inga angivna)"}\n${clip(u.bio, 1500)}`);
    }
    case "sitePage": {
      const page = await prisma.sitePage.findFirst({ where: { slug: target.id }, select: { title: true, body: true } });
      if (!page) return NOT_FOUND;
      return wrapUntrusted(`sidan ${page.title}`, `${page.title}\n${clip(page.body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), 4000)}`);
    }
  }
  return NOT_FOUND;
}

// ── search_site ─────────────────────────────────────────────────────────────

export async function searchSite(query: string): Promise<string> {
  const q = query.trim();
  if (q.length < 2) return "Skriv minst två tecken.";
  const has = { contains: q, mode: "insensitive" as const };
  const [projects, ideas, challenges, calls, members] = await Promise.all([
    prisma.project.findMany({ where: { ...PUBLIC_PROJECT_WHERE, OR: [{ title: has }, { summary: has }, { description: has }] }, take: 6, select: { slug: true, title: true, summary: true, phase: true } }),
    prisma.idea.findMany({ where: { hiddenAt: null, status: { not: "draft" }, OR: [{ title: has }, { description: has }] }, take: 5, select: { id: true, title: true } }),
    prisma.challenge.findMany({ where: { publishedAt: { not: null }, OR: [{ title: has }, { description: has }] }, take: 4, select: { slug: true, title: true, closesAt: true } }),
    prisma.fundingCall.findMany({ where: { status: "PUBLISHED", slug: { not: null }, OR: [{ title: has }, { summary: has }] }, take: 5, select: { slug: true, title: true, deadline: true } }),
    prisma.user.findMany({ where: { showProfile: true, OR: [{ name: has }, { bio: has }, { skills: { some: { skill: { name: has } } } }] }, take: 5, select: { id: true, name: true, bio: true } }),
  ]);
  const parts = [
    lines("Projekt", projects.map((p) => `- ${p.title} (/projects/${p.slug}, fas ${p.phase})${p.summary ? `: ${clip(p.summary, 160)}` : ""}`)),
    lines("Idéer", ideas.map((i) => `- ${i.title} (/ideas/${i.id})`)),
    lines("Utmaningar", challenges.map((c) => `- ${c.title} (/challenges/${c.slug}, stänger ${day(c.closesAt)})`)),
    lines("Utlysningar", calls.map((c) => `- ${c.title} (/utlysningar/${c.slug}${c.deadline ? `, sista dag ${day(c.deadline)}` : ""})`)),
    lines("Medlemmar", members.map((m) => `- ${m.name ?? "(inget namn)"} (/members/${m.id})${m.bio ? `: ${clip(m.bio, 120)}` : ""}`)),
  ].filter(Boolean);
  return parts.length ? wrapUntrusted(`sökträffar för "${q}"`, parts.join("\n\n")) : `Inga träffar på "${q}".`;
}

// ── read_platform (site admins) ─────────────────────────────────────────────

export async function readPlatform(): Promise<string> {
  const [byPhase, drafts, ideas, users, flags, reports, suggestions, calls] = await Promise.all([
    prisma.project.groupBy({ by: ["phase"], where: PUBLIC_PROJECT_WHERE, _count: { _all: true } }),
    prisma.project.count({ where: { publishedAt: null, archivedAt: null, removedAt: null } }),
    prisma.idea.count({ where: { hiddenAt: null, status: { not: "draft" } } }),
    prisma.user.count(),
    prisma.contentFlag.count({ where: { status: "PENDING" } }),
    prisma.impactReport.count({ where: { verifiedAt: null, rejectedAt: null } }),
    prisma.suggestion.count({ where: { status: "pending" } }),
    prisma.fundingCall.count({ where: { status: "PUBLISHED" } }),
  ]);
  return [
    `Publika projekt per fas: ${byPhase.map((p) => `${p.phase} ${p._count._all}`).join(", ") || "inga"}`,
    `Utkast: ${drafts}. Publika idéer: ${ideas}. Medlemmar: ${users}. Öppna utlysningar: ${calls}.`,
    `Väntar på site-admin: ${flags} innehållsflaggor, ${reports} impactrapporter, ${suggestions} nya förbättringsförslag.`,
  ].join("\n");
}
