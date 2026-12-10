import json, os, re
S = os.path.dirname(os.path.abspath(__file__))
links = json.load(open(S + "/links.json"))
SLUG = "infos-datordonation"
P = "/projects/[slug]"

def url(p):
    if not p.startswith("/") or "*" in p or p.startswith("/api"):
        return None
    p = p.replace("[slug]", SLUG, 1) if p.startswith(P) else p
    if re.search(r"\[[^\]]+\]", p):
        return None
    return "https://goodtribes.org/sv" + ("" if p == "/" else p)

def frm(p):
    out = []
    for f in links.get(p, []):
        b = os.path.basename(f).rsplit(".", 1)[0]
        if b in ("page", "actions", "layout"):
            b = os.path.dirname(f).replace("./app/[locale]", "").replace("/(workspace)", "").replace("/(public)", "") or "/"
            b = (b + (" (meny)" if "layout" in f else ""))
        if b not in out:
            out.append(b)
    return out[:5]

# s: ok | dup (gör samma sak som något annat) | old (äldre dubblett) | redir | gone (förslag: ta bort)
def it(p, n, d, s="ok", m="", dup=None):
    return {"p": p, "n": n, "d": d, "s": s, "m": m, "dup": dup, "u": url(p), "f": frm(p)}

BOX = {}
def box(k, title, about, items):
    BOX[k] = {"t": title, "a": about, "i": items}

box("in-start", "Startsidan", "Första sidan för alla. Drömrutan ställer Drömguidens fem frågor direkt på startsidan.", [
    it("/", "Startsidan", "Drömrutan, karusellen, gemenskapen (vad folk gjort, ♥ Tacka), projektkort, utmaningar och utlysningar.", m="SitePage, HomeHeroSlide, ActivityEvent, Kudos", dup="flode"),
    it("/how-it-works", "Hur det fungerar", "Förklarar resan från dröm till impact."),
    it("/about", "Om GoodTribes", "Redigerbar text (SitePage) och de fyra rutorna Leva, Må, Göra gott, Dröm stort.", m="SitePage, SandboxHeroSettings"),
    it("/privacy", "Integritet", "Redigerbar text.", m="SitePage"),
    it("/terms", "Villkor", "Redigerbar text.", m="SitePage"),
    it("/code-of-conduct", "Uppförandekod", "Redigerbar text.", m="SitePage"),
    it("/participant-agreement", "Deltagaravtal", "Det man godkänner när man går med i ett projekt."),
    it("/pages/[slug]", "Egna sidfotssidor", "Sidor som site-admins lägger till i sidfoten.", m="SitePage"),
])
box("in-ideas", "Idéflödet", "Idéer som någon delat och som vem som helst kan ta vidare till ett projekt.", [
    it("/ideas", "Idéflödet", "Lista med idéer, röster och följare.", m="Idea, IdeaVote, IdeaFollower"),
    it("/ideas/[id]", "En idé", "Revisioner, medskapare, argument och knappen för att driva idén som projekt.", m="Idea, IdeaRevision, IdeaContributor"),
    it("/ideas/new", "Ny idé", "Eget formulär för att skriva en idé. Delning sker också från Drömguiden (Din dröm).", "dup", "Idea", dup="skriva"),
])
box("in-challenges", "Utmaningar", "En verifierad organisation ställer en fråga med deadline. Svaren är vanliga idéer.", [
    it("/challenges", "Utmaningar", "Alla öppna utmaningar.", m="Challenge"),
    it("/challenges/[slug]", "En utmaning", "Frågan, svaren (idéer) och utvalda idéer.", m="Challenge, Idea"),
    it("/challenges/[slug]/edit", "Redigera utmaning", "För organisationens ledare."),
    it("/org/[slug]/challenges/new", "Ny utmaning", "Skapas från organisationssidan."),
])
box("in-utlys", "Utlysningar", "Finansiärers utlysningar (Vinnova, Formas med flera), importerade varje dag och granskade av en admin.", [
    it("/utlysningar", "Utlysningar", "Öppna utlysningar med filter på vem som får söka.", m="FundingCall, FundingSource"),
    it("/utlysningar/[slug]", "En utlysning", "Vår sammanfattning, fakta, länk till finansiären och idéerna.", m="FundingCall, Idea"),
])
box("in-ideaverkstad", "Idéverkstaden", "Chattbrainstorm i grupp med @AI och tankekartor. Överlappar Idéflödet och projektens idésessioner.", [
    it("/ideaverkstad", "Idéverkstaden", "Lista över brainstormtrådar som inte hör till något projekt.", "dup", "Room (IDEA_THREAD)", dup="brainstorm"),
    it("/ideaverkstad/new", "Ny tråd", "Startar en brainstormtråd.", "dup", "Room, Message", dup="skriva"),
    it("/ideaverkstad/[roomId]", "En tråd", "Chatt med @AI och tankekarta.", "dup", "Room, Message, MindMap", dup="brainstorm"),
    it("/ideaverkstad/[roomId]/plan", "Trådens plan", "AI-plan för att göra tråden till ett projekt.", "dup", "AiProjectPlan"),
])
box("in-dreamwall", "Drömväggen", "En vägg där man postar korta drömmar och reagerar på andras. Länkas bara från sidfoten.", [
    it("/dream-wall", "Drömväggen", "Korta drömposter med reaktioner, egen modell och egen moderering.", "dup", "DreamWallPost", dup="skriva"),
])
box("in-feed", "Flödet /feed", "Ett globalt flöde av aktivitet. Samma komponent som projektens aktivitetslogg.", [
    it("/feed", "Flödet", "Alla händelser på plattformen, gilla och kommentera.", "dup", "ActivityEvent, FeedPost", dup="flode"),
])
box("in-find", "Hitta projekt och småuppgifter", "Vägar för den som vill hjälpa till i stället för att starta något.", [
    it("/projects", "Alla projekt", "Projektlistan med filter.", m="Project"),
    it("/micro-tasks", "Första uppgifter", "Öppna första uppgifter i alla publicerade projekt, med filter.", m="KanbanCard"),
])
box("in-event", "Event med QR-kod", "Kvällens sida när GoodTribes håller ett event.", [
    it("/e/[code]", "Kvällens sida", "Det man når via QR-koden på eventet.", m="Event"),
    it("/e/[code]/skarm", "Storskärmen", "Visas på skärmen i lokalen."),
])
box("dream", "Drömguiden", "Huvudvägen in i ett projekt: fem frågor, villkor, en sammanfattning och sedan ett utkast med eller utan AI. Ingen inloggning förrän man skapar.", [
    it("/projects/new", "Drömguiden", "Fem frågor, villkor och sammanfattning. Skapar ett utkastprojekt.", m="Project, DreamConversation, Room (AI_INTAKE)", dup="skriva"),
    it("/projects/new/samtal/[roomId]", "Drömsamtalet", "Den äldre chattvägen in. Bara samtal som redan påbörjats kan avslutas.", "old", "Room, DreamConversation"),
    it("/fork/new", "Forka ett projekt", "Kopiera ett projekt och kreditera originalets tokeninnehavare.", m="Project, ForkContributorCredit"),
])
box("outside", "Verktyg utanför projekt", "Samma verktyg som i projektens faser, men som lösa utkast som inte hör till något projekt.", [
    it("/lean-canvas", "Canvasutkast", "Lista över fristående canvasutkast.", "dup", "LeanCanvasDraft", dup="canvas"),
    it("/lean-canvas/new", "Nytt canvasutkast", "", "dup", "LeanCanvasDraft", dup="canvas"),
    it("/lean-canvas/[draftId]", "Ett canvasutkast", "", "dup", "LeanCanvasDraft", dup="canvas"),
    it("/value-proposition", "Värdeerbjudandeutkast", "Lista över fristående utkast.", "dup", "ValuePropositionDraft", dup="vp"),
    it("/value-proposition/new", "Nytt utkast", "", "dup", "ValuePropositionDraft", dup="vp"),
    it("/value-proposition/[draftId]", "Ett utkast", "", "dup", "ValuePropositionDraft", dup="vp"),
    it("/whiteboard", "Whiteboards", "Fristående whiteboards, alla listas öppet.", "gone", "WhiteboardDraft"),
    it("/whiteboard/new", "Ny whiteboard", "", "gone", "WhiteboardDraft"),
    it("/whiteboard/[draftId]", "En whiteboard", "", "gone", "WhiteboardDraft"),
])

PH = {
 "ph-1": ("Dröm (Idé)", P+"/ide", "Fem steg, ett i taget: om projektet, canvas, omvärld, intervjuer, mål. Varje steg har kort, AI-utkast och Klar.", "Project, WikiPage, KanbanCard, ProjectForm", "guide"),
 "ph-2": ("Uppstart", P+"/uppstart", "Sex steg: värdeerbjudande, impactmodell, projektplan, MVP-test med mera, och grinden.", "ProjectPlan, PilotEvaluation, MvpTest, PhaseGateDecision", "plan-uppstart"),
 "ph-3": ("Lansering", P+"/lansering", "Lanseringen och piloten (enum PRODUCTION), med lanseringsplan och utvärdering på samma sida.", "LaunchPlan, PilotEvaluation, ImpactMetric, PhaseGateDecision", "plan-lansering"),
 "ph-4": ("Etablera", P+"/etablera", "Etableringsplanen och teamets roller, och grinden.", "EstablishmentPlan, PhaseGateDecision", "plan-etablera"),
 "ph-5": ("Skala", P+"/skala", "Skalningsplanen och regionala instanser, och grinden.", "ScalingPlan, ProjectInstance, PhaseGateDecision", "plan-skala"),
 "ph-6": ("Impact", P+"/impactfasen", "Uppföljning, partnerbekräftelser och beslutet: fortsätt, replikera eller avsluta.", "ImpactFollowup, ImpactConfirmation", "plan-impact"),
}
for k, (n, p, d, m, dup) in PH.items():
    items = [it(p, "Fassidan " + n, d, m=m, dup=dup)]
    if k == "ph-1":
        items.append(it(P + "/guide", "Gamla adressen /guide", "Skickar vidare till /ide.", "redir"))
    if k == "ph-6":
        items.append(it("/bekrafta/[token]", "Partner bekräftar", "En partner bekräftar ett resultat via länk, utan konto.", m="ImpactConfirmation"))
    box(k, "Fas: " + n, "Fassidan har stegen, AI-utkasten, grinden och fasbonusen.", items)

box("tools", "Verktyg i fasen", "Verktygen som fassidornas steg länkar till. De hör till projektet och har versioner.", [
    it(P+"/lean-canvas", "Social Lean Canvas", "Projektets canvas med versioner, kommentarer och förslag.", m="LeanCanvas, LeanCanvasVersion", dup="canvas"),
    it(P+"/customer-model", "Kundmodell", "En vy av canvasen: kundsegment, early adopters, alternativ.", m="LeanCanvas"),
    it(P+"/value-proposition", "Värdeerbjudande", "Uppstart.", m="ValueProposition, ValuePropositionVersion", dup="vp"),
    it(P+"/impact-model", "Impactmodell", "Förändringsteorin bakom canvasens Impact-block.", m="ImpactModel"),
    it(P+"/interviews", "Målgruppsintervjuer", "Guide, formulär, direktintervjuer och svar per antagande.", m="ProjectForm, ProjectFormResponse"),
    it(P+"/market-scan", "Omvärldsbevakning", "Fyra sektioner och en slutsats.", m="MarketScanEntry, MarketScanConclusion"),
    it(P+"/impact", "Impactverktyget", "Mätetal och rapporter som en admin verifierar. Namnet förväxlas med Impactfasen.", m="ImpactMetric, ImpactReport"),
    it(P+"/idea-sessions", "Idésessioner", "Brainstormtrådar inne i projektet. Samma sak som Idéverkstaden.", "dup", "Room", dup="brainstorm"),
])
box("proposals", "Förslag och kommentarer", "Alla kan föreslå ändringar i projektets texter, och ledarna godkänner. Kommentarstrådar per fält. Används av fassidorna, canvasen, assistenterna och agenterna.", [
    it(P+"/changes", "Föreslagna ändringar", "Väntande förslag per fas och dokument, för ledarna.", m="ProjectRevision, FieldComment"),
])

OLD = {
 "old-1": ("Gamla guiden och sprintar", [
    it(P+"/guide/[phase]", "Gamla guiden per fas", "Checklistbaserad guide för faserna efter Idé. Nås bara via ?step=__legacy.", "old", "InitiativeChecklistItem", dup="guide"),
    it(P+"/sprints", "Designsprintar", "Sprintar med faser, röster, bidrag och whiteboard. Egen planering bredvid tidslinjen.", "old", "Sprint, SprintPhase, SprintVote", dup="planering"),
    it(P+"/sprints/[sprintId]", "En sprint", "", "old", "Sprint", dup="planering")]),
 "old-2": ("Projektplan", [it(P+"/project-plan", "Projektplan", "Samma projektplan som i Uppstart, på en egen sida. Ligger i projektmenyn.", "old", "ProjectPlan", dup="plan-uppstart")]),
 "old-3": ("Lanseringsplan och pilot", [
    it(P+"/launch-plan", "Lanseringsplan", "Samma lanseringsplan som på Lanseringssidan.", "old", "LaunchPlan", dup="plan-lansering"),
    it(P+"/pilot-evaluation", "Pilotutvärdering", "Samma utvärdering som på Lanseringssidan.", "old", "PilotEvaluation", dup="plan-lansering")]),
 "old-4": ("Etableringsplan och granskning", [
    it(P+"/establishment-plan", "Etableringsplan", "Samma plan som på Etableringssidan.", "old", "EstablishmentPlan", dup="plan-etablera"),
    it(P+"/review-request", "Granskningsbegäran", "Be Granskningsrådet granska projektet.", "old", "ReviewCouncilRequest", dup="plan-etablera")]),
 "old-5": ("Skalningsplan och instanser", [
    it(P+"/scaling-plan", "Skalningsplan", "Samma plan som på Skalasidan.", "old", "ScalingPlan", dup="plan-skala"),
    it(P+"/scale", "Regionala instanser", "Instanser och mognadspoäng (ProjectMaturity) som föreslår nästa fas, liksom grinden gör.", "old", "ProjectInstance, ProjectMaturity", dup="plan-skala")]),
 "old-6": ("Impactuppföljning", [it(P+"/impact-followup", "Impactuppföljning", "Samma uppföljning som på Impactfasens sida.", "old", "ImpactFollowup", dup="plan-impact")]),
}
for k, (t, items) in OLD.items():
    box(k, t, "Äldre sida som visar och ändrar samma data som en fassida.", items)

box("arbetsyta", "Arbetsytan", "Projektets nav för medlemmar: vägen genom faserna, agenternas förslag, coachen och väntande beslut.", [
    it(P+"/arbetsyta", "Arbetsytan", "Vägen, nästa steg, agenternas förslag, flödet.", m="AgentSuggestion, ActivityEvent", dup="flode"),
    it(P+"/activity", "Aktivitetslogg", "Samma flödeskomponent som /feed, för ett projekt.", "dup", "ActivityEvent", dup="flode"),
])
box("hub-work", "Att göra", "Där arbetet planeras och följs.", [
    it(P+"/tasks", "Tavlan", "Kanbankorten. Klart kort ger Tribe Tokens.", m="KanbanCard", dup="planering"),
    it(P+"/tidslinje", "Tidslinjen", "Korten per fas och steg, och besluten.", m="KanbanCard, ProjectDecision", dup="planering"),
    it(P+"/moten", "Möten", "Anteckningar som blir beslut och kort.", m="ProjectMeeting, MeetingItem"),
    it(P+"/calendar", "Kalender", "Projektets händelser.", m="CalendarEvent"),
    it(P+"/calendar/new", "Ny händelse", ""),
    it(P+"/roadmap", "Roadmap", "Milstolpar och fasmål. Visar ungefär samma sak som tidslinjen, från andra tabeller.", "dup", "Milestone, PhaseTarget", dup="planering"),
    it(P+"/kanban", "Gamla adressen /kanban", "Skickar till tavlan.", "redir"),
])
box("hub-docs", "Dokument", "Projektets texter och filer.", [
    it(P+"/wiki", "Wiki", "Sidor med ansvarig och granskning.", m="WikiPage, PageReview"),
    it(P+"/files", "Filer", "", m="File"),
    it(P+"/updates", "Uppdateringar", "Inlägg med läge, publika eller interna.", m="BlogPost"),
    it(P+"/formular", "Formulär", "Formulär och svar, även intervjuformulär.", m="ProjectForm"),
    it(P+"/puls", "Impactpuls", "Hur gick det den här månaden? Bara medlemmar.", m="ImpactPulse"),
    it(P+"/presentation", "Presentation", "Projektet som bildspel."),
])
box("hub-money", "Pengar och beslut", "Röster, pengar och tokens.", [
    it(P+"/polls", "Omröstningar", "Viktade med Tribe Tokens.", m="Poll, PollVote"),
    it(P+"/tokens", "Tribe Tokens", "Vem har tjänat vad, och stiftelsens andel.", m="TokenLedger"),
    it(P+"/funding", "Insamling", "Manuell tills Stripe finns i produktionen.", m="FundingCampaign, FundingPledge"),
    it(P+"/funding/recurring", "Månadsgivare", ""),
    it(P+"/funding-applications", "Ansökningar", "Ansökningar till finansiärer.", m="FundingApplication"),
    it(P+"/profit-distribution", "Vinstfördelning", "Bara kommersiella projekt.", m="ProfitDistributionProposal"),
])
box("hub-chat", "Chatt och inkorg", "Samtal och det som väntar på svar.", [
    it("/messages", "Meddelanden", "All chatt: projektkanaler, organisationer och direktmeddelanden.", m="Room, Message", dup="kanaler"),
    it("/messages/[roomId]", "En konversation", "", m="Room, Message"),
    it("/kanaler", "Kanallistan", "Alla kanaler i ens projekt och organisationer. Samma rum som Meddelanden visar.", "dup", "Room", dup="kanaler"),
    it(P+"/kanaler", "Projektets kanaler", "Skickar till Meddelanden.", "redir"),
    it(P+"/inkorg", "Inkorgen", "För ledare: allt som väntar på svar i projektet. Liknar Att göra i den personliga raden.", "dup", "", dup="attgora"),
])
box("hub-settings", "Inställningar", "För ledarna.", [
    it(P+"/edit", "Redigera projektet", "Namn, bild, publicering, ta bort."),
    it(P+"/members", "Medlemmar", "Roller och förfrågningar.", m="ProjectMember"),
    it(P+"/alumni", "Alumner", "Tidigare medlemmar.", m="ProjectAlumni"),
    it(P+"/partnerships", "Partnerskap", "Organisationer som samarbetar.", m="Partnership"),
    it(P+"/legal-type", "Juridisk form", "Byte av form via omröstning.", m="LegalTypeChangeRequest"),
    it(P+"/ai-review", "AI-inställningar", "AI-läge, krediter, ansök om mer.", m="AiCreditEntry"),
])
box("public", "Publika sidan", "Det besökare ser av ett publicerat projekt.", [
    it(P, "Projektsidan", "", m="Project"),
    it(P+"/teamet", "Teamet", ""),
    it(P+"/uppdateringar", "Uppdateringar", "De publika inläggen.", m="BlogPost"),
    it(P+"/stod", "Stöd projektet", ""),
    it(P+"/faq", "Frågor och svar", ""),
    it(P+"/kommentarer", "Kommentarer", ""),
    it("/f/[formSlug]", "Publikt formulär", "Svara på ett formulär eller en intervju utan konto.", m="ProjectFormResponse"),
    it("/f/[formSlug]/ta-bort", "Ta bort mitt svar", "Med en egen länk."),
    it("/gast/[token]", "Gästlänk", "Kommentera utan konto (#617, byggs nu)."),
])
box("personal", "Personligt", "Det som hör till en inloggad person.", [
    it("/my-goodtribes", "Mitt GoodTribes", "Att göra, mina projekt, följer, aktivitet, kopplingar.", dup="attgora"),
    it("/notifications", "Notiser", "Med Påminn senare.", m="Notification"),
    it("/profile", "Profil", "", m="User, UserSkill"),
    it("/profile/setup", "Fyll i profilen", ""),
    it("/settings", "Inställningar", "Konto, coachnivå, radera konto."),
    it("/suggestions", "Förslag till GoodTribes", "Privat feedback till site-admins.", m="Suggestion"),
    it("/shared-profile/[token]", "Delad profil", ""),
    it("/welcome", "Välkommen", "Ett namn efter första inloggningen.", dup="intro"),
    it("/onboarding", "Gamla introduktionen", "Ersatt av /welcome, nås bara från profilformuläret.", "old", "User", dup="intro"),
    it("/login", "Logga in", ""), it("/signup", "Bli medlem", ""),
    it("/invite/[token]", "Inbjudan till projekt", ""), it("/invite/org/[token]", "Inbjudan till organisation", ""),
    it("/oauth/authorize", "Koppla egen assistent", "Godkänn Claude, ChatGPT eller annan assistent."),
    it("/workplace", "Gamla adressen /workplace", "Skickar till Mitt GoodTribes.", "redir"),
    it("/dashboard", "Gamla adressen /dashboard", "Skickar till Mitt GoodTribes.", "redir"),
])
box("community", "Gemenskap", "Människor, kompetenser och organisationer.", [
    it("/members", "Medlemmar", "", m="User"), it("/members/[id]", "En medlem", ""),
    it("/mentors", "Mentorer", "", m="Mentor"), it("/mentors/apply", "Bli mentor", ""), it("/mentors/[userId]", "En mentor", ""),
    it("/skill", "Kompetenser", "", m="Skill"), it("/skill/[slug]", "En kompetens", ""),
    it("/org", "Organisationer", "", m="Organisation"), it("/org/new", "Ny organisation", ""),
    it("/org/[slug]", "Organisationssidan", "Utmaningar, projekt, mål, medlemmar.", m="Organisation, Challenge", dup="org"),
    it("/org/[slug]/edit", "Redigera organisation", "", dup="org"),
    it("/org/[slug]/partnerships", "Organisationens partnerskap", ""),
    it("/work", "Organisationernas arbetsyta", "Äldre yta för samma organisationer.", "dup", "Organisation", dup="org"),
    it("/work/[slug]/tasks", "Organisationens uppgifter", "Egen uppgiftsmodell bredvid kanbankorten.", "dup", "WorkspaceTask", dup="org"),
    it("/work/[slug]/admin", "Organisationens admin", "Medlemmar och förfrågningar, som /org/[slug]/edit.", "dup", "OrganisationMember", dup="org"),
    it("/search", "Sök", "Projekt, idéer, medlemmar via Meilisearch."),
    it("/academy", "Academy", "Guider. Länkas bara från sidfoten.", "dup", "AcademyGuide"),
    it("/academy/[id]", "En guide", ""), it("/academy/new", "Ny guide", ""),
])
box("council", "Granskningsrådet", "Valt råd som hanterar anmälda regelbrott.", [
    it("/granskningsradet", "Granskningsrådet", "", m="ReviewCouncilMember"),
    it("/granskningsradet/anmal", "Anmäl", "", m="ExclusionCase"),
    it("/granskningsradet/arenden", "Ärenden", ""), it("/granskningsradet/arenden/[caseId]", "Ett ärende", ""),
    it("/granskningsradet/arenden/[caseId]/svara", "Svara", ""),
    it("/granskningsradet/etik", "Etik", ""), it("/granskningsradet/forfragningar", "Förfrågningar", "Granskningsbegäran från projekt."),
])
ADM = ["projects","users","organisations","applications","ai-credits","feature-flags","metrics","content-flags","suggestions","impact-reports","invoicing","entities","legal-type","profit-distribution","council","ethics","events","funding-calls","funding-sources","site-copy","hero-carousel","about-pillars","api-keys","token-backfill"]
box("admin", "Site-admin", "Verktyg för site-admins.", [it("/site-admin", "Översikt", "")] + [it("/site-admin/" + a, a, "") for a in ADM])
box("gt", "GT-ekonomin", "Bygger på GoodTribes Token, som inte tjänas sedan #527. Det som finns kan fortfarande spenderas.", [
    it("/shop", "Butiken", "Spendera GT.", "dup", "ShopItem, ShopRedemption, GtLedger"),
    it("/impact-fond", "Impact-fonden", "Röstrundor viktade med GT.", "dup", "ImpactFundLedger, PlatformPoll"),
    it("/impact-fond/mina-fordelningar", "Mina fördelningar", "", "dup", "PersonalProfitAllocation"),
    it("/hall-of-impact", "Hall of Impact", "Avslutade projekt (alumni). Länkas bara från sidfoten.", "dup", "ProjectAlumni"),
    it("/site-admin/shop", "Butikens admin", ""), it("/site-admin/impact-fund", "Fondens admin", ""),
])
box("external", "Kopplingar utåt", "Andra program pratar med GoodTribes. Allt som skrivs blir förslag, som när en medlem gör det.", [
    it("/mcp", "Egen assistent (MCP)", "Medlemmens Claude eller ChatGPT läser och föreslår, med medlemmens behörighet.", m="AssistantConnection, AssistantAction"),
    it("/api/v1", "Publikt API", "Det som redan syns på sajten, som JSON."),
    it("/api/admin/ops", "Admin-API", "Site-admins och Claude Code kör plattformens egna åtgärder.", m="ApiKey, AiJob"),
    it("/org/[slug]/webhooks", "Webhooks", "Organisationer får händelser när idéer delas och drivs.", m="OrgWebhook"),
])
ENG = {
 "e-ai": ("AI-motorn", "Varje AI-anrop går genom en grind: rätt modell, krediter från rätt konto, tak, loggning. Agenterna, coachen, fyllnadsjobben och batch-kön bor här.", [("lib/aiMode.ts", "grinden getAiClientFor"), ("lib/aiTasks.ts", "registret över alla AI-uppgifter"), ("lib/aiCredits.ts", "krediter per projekt och pooler"), ("lib/aiJobs.ts", "fyllningar som jobb"), ("lib/projectAgents.ts", "bakgrundsagenterna"), ("components/CoachDock.tsx", "coachen i hörnet")]),
 "e-prop": ("Förslagsmotorn", "Ändringsförslag och kommentarer på varje fält i projektets texter. Ledare godkänner. Assistenter och agenter skriver hit.", [("lib/proposableFields.ts", "vilka fält som kan få förslag"), ("lib/fieldComments.ts", "kommentarstrådar"), ("lib/aiSuggestions.ts", "agenternas förslag")]),
 "e-out": ("Notiser och outbox", "Notiser, webhooks och bakgrundsjobb läggs i en kö som sveps var femte minut. Det enda schemalagda jobbet som är påslaget.", [("lib/outbox.ts", "kön"), ("lib/notify.ts", "notiser"), ("/api/cron/process-outbox", "svepet")]),
 "e-search": ("Sök", "Meilisearch, med en kö som speglas i Redis så att inget tappas vid omstart.", [("lib/meili.ts", "indexering"), ("/search", "söksidan")]),
 "e-mod": ("Moderering", "Flaggat innehåll, dolda poster och spärrar. Varje ny yta där användare skriver måste kopplas hit.", [("lib/contentModeration.ts", "dölj och visa"), ("/site-admin/content-flags", "modereringskön")]),
 "e-tok": ("Tokens", "Tribe Tokens tjänas för klara kort och ger röst och vinstandel i projektet. GoodTribes Token (GT) är plattformsvid men tjänas inte sedan #527.", [("lib/tokens.ts", "awardTokens, enda stället som mintar"), ("TokenLedger", "Tribe Tokens"), ("GtLedger", "GT"), ("LedgerJournalEntry", "dubbel bokföring")]),
}
for k, (t, a, fl) in ENG.items():
    box(k, t, a, [{"p": f, "n": n, "d": "", "s": "ok", "m": "", "dup": None, "u": None, "f": []} for f, n in fl])

DUP = {
 "skriva": ("Skriva en dröm eller idé", "Fyra ställen att skriva ner en dröm, med fyra olika modeller. Var och en behöver moderering, integritet och radering.", "Behåll Drömguiden och Idéflödet. Drömväggen och Idéverkstadens nya trådar går upp i dem."),
 "flode": ("Flöde av vad som händer", "Samma flödeskomponent (ActivityFeed) visas på fyra platser.", "Behåll startsidans gemenskap och arbetsytans flöde. /feed och projektets aktivitetslogg kan bli filter där."),
 "brainstorm": ("Brainstorm i chatt", "Idéverkstaden och projektets idésessioner är samma sorts rum, med och utan projekt.", "En brainstormfunktion, inne i projektet eller i Idéflödet."),
 "guide": ("Idéfasen och gamla guiden", "Den gamla checklistguiden finns kvar bakom ?step=__legacy, bredvid fassidorna.", "Ta bort gamla guiden. Fassidorna har ersatt den."),
 "plan-uppstart": ("Projektplanen", "Uppstartssidan och /project-plan läser och skriver samma ProjectPlan.", "Flytta in i Uppstart, låt /project-plan skicka vidare."),
 "plan-lansering": ("Lanseringsplan och pilotutvärdering", "Lanseringssidan och två egna sidor läser och skriver samma LaunchPlan och PilotEvaluation.", "Flytta in i Lansering, låt de gamla adresserna skicka vidare."),
 "plan-etablera": ("Etableringsplanen", "Etableringssidan och /establishment-plan läser och skriver samma EstablishmentPlan. Granskningsbegäran hör till samma fas.", "Flytta in i Etablera."),
 "plan-skala": ("Skalningsplanen och instanserna", "Skalasidan visar redan ScalingPlan och ProjectInstance. /scale har dessutom en mognadspoäng som föreslår nästa fas, precis som grinden.", "Flytta in i Skala, låt mognadspoängen gå."),
 "plan-impact": ("Impactuppföljningen", "Impactfasens sida och /impact-followup läser och skriver samma ImpactFollowup.", "Flytta in i Impactfasen."),
 "planering": ("Planera arbetet", "Tre sätt att planera: korten (tavla och tidslinje), roadmap med milstolpar och fasmål, och sprintar med sju egna modeller.", "Korten är det enda som ger tokens och syns i grindarna. Roadmap och sprintar går upp i tidslinjen."),
 "canvas": ("Social Lean Canvas", "Projektets canvas och fristående canvasutkast som inte hör till något projekt.", "Behåll projektets canvas. Göm utkasten."),
 "vp": ("Värdeerbjudande", "Projektets värdeerbjudande och fristående utkast.", "Behåll projektets. Göm utkasten."),
 "org": ("Organisationens sida", "/org och /work är två ytor för samma organisation, med var sin admin och /work med en egen uppgiftsmodell.", "Slå ihop till /org. Uppgifterna blir kort eller tas bort."),
 "kanaler": ("Kanaler och meddelanden", "/kanaler listar samma rum som Meddelanden redan visar.", "Behåll Meddelanden."),
 "attgora": ("Det som väntar på mig", "Projektets inkorg för ledare och Att göra i den personliga raden och Mitt GoodTribes visar delvis samma saker.", "Låt inkorgens rader ingå i Att göra, eller behåll inkorgen som ledarvy."),
 "intro": ("Första inloggningen", "/welcome ersatte /onboarding, men den gamla nås fortfarande från profilformuläret.", "Ta bort /onboarding."),
}
groups = {}
for k, b in BOX.items():
    for x in b["i"]:
        if x["dup"]:
            groups.setdefault(x["dup"], []).append(dict(x, box=k, bt=b["t"]))
DUPS = {g: {"t": t, "same": same, "prop": prop, "m": groups.get(g, [])} for g, (t, same, prop) in DUP.items()}
for g, v in DUPS.items():
    assert len(v["m"]) >= 2, (g, len(v["m"]))
json.dump({"box": BOX, "dup": DUPS}, open(S + "/data.json", "w"), ensure_ascii=False)
print(len(BOX), "delar", sum(len(b["i"]) for b in BOX.values()), "rader", len(DUPS), "dubbletter")
