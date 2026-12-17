// SUITE=simple for scripts/model-test.mjs (#742, #745): eight of the small AI tasks
// a person always checks, with the app's own prompts (src/lib/prompts/) and
// material from simple-projects.json. Each task builds the request the app
// sends and checks the answer the way the app does before it keeps it.
//
// check() returns { shape, complete, grounded }:
//   shape     the answer has the form the app needs (tool input, JSON, a question)
//   complete  nothing the app would drop or cut (no max_tokens stop, rules kept)
//   grounded  quotes really are in the material (the app drops the rest)

export function simpleTasks({ load, wrapUntrusted, guideQuestions }) {
  return Promise.all([
    load("lib/prompts/agentSummary.ts"),
    load("lib/prompts/meetingSuggest.ts"),
    load("lib/prompts/projectUpdate.ts"),
    load("lib/prompts/taskEstimate.ts"),
    load("lib/prompts/guideFollowUp.ts"),
    load("lib/meetingRules.ts"),
    load("lib/projectAgentRules.ts"),
    load("lib/prompts/sdgSuggestion.ts"),
    load("lib/prompts/aboutDraft.ts"),
    load("lib/prompts/nextCards.ts"),
    load("lib/projectPhase.ts"),
  ]).then(([S, M, U, E, G, MR, AR, SDG, AB, NC, PP]) => {
    const list = (xs) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "(inga)");
    const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter((s) => s.trim()).length;
    const noMarkup = (t) => !/^\s*([-*•]|#{1,6}\s|\d+\.)\s/m.test(t) && !/\*\*/.test(t);
    // Every figure in an answer must be in the material ("Hitta inte på siffror").
    const figuresIn = (t, material) => (t.match(/\d+/g) ?? []).every((f) => material.includes(f));
    const words = (t) => t.split(/\s+/).filter(Boolean).length;
    // The Idé phase with its first step ("Beskriv projektet") done: the rest
    // are the open steps runNextCardsJob lists.
    const openSteps = PP.getChecklistForPhase("IDEA").filter((s) => !s.parentKey && s.key !== "dream_defined");
    const existingCards = (p) => [...(p.update?.doneCards ?? []), ...(p.meeting?.cards ?? [])];

    return [
      {
        key: "summary",
        label: "Diskussionens sammanfattning",
        build: (p) => {
          const posts = p.posts.join("\n");
          return {
            max_tokens: 1200,
            system: S.SUMMARY_SYSTEM,
            tool: S.SUMMARY_TOOL,
            content: [`Projekt: ${p.title}`, wrapUntrusted("Inlägg i projektets kanaler", posts)].join("\n\n"),
            material: posts,
          };
        },
        check: (input, _text, p) => {
          const points = Array.isArray(input?.points) ? input.points : [];
          const kept = AR.coerceSummary(input, p.posts.join("\n"));
          return { shape: points.length > 0 && points.length <= 6, complete: kept.length === points.length, grounded: points.length > 0 && kept.length === points.length };
        },
      },
      {
        key: "meeting",
        label: "Förslag från mötet",
        build: (p) => {
          const m = p.meeting;
          return {
            max_tokens: 2500,
            system: M.MEETING_SYSTEM,
            tool: M.MEETING_TOOL,
            content: [
              `Projekt: ${p.title}`,
              `Möte: ${m.title}`,
              wrapUntrusted("Projektets beslut hittills", list(m.decisions)),
              wrapUntrusted("Projektets öppna uppgifter", list(m.cards)),
              wrapUntrusted("Anteckningar från mötet", m.notes),
            ].join("\n\n"),
            material: m.notes,
          };
        },
        check: (input, _text, p) => {
          const m = p.meeting;
          const ds = Array.isArray(input?.decisions) ? input.decisions : [];
          const cs = Array.isArray(input?.cards) ? input.cards : [];
          const kept = MR.coerceMeetingSuggestions(input, m.notes, { decisions: m.decisions, cards: m.cards });
          const keptCount = Array.isArray(kept) ? kept.length : 0; // one list of DECISION and CARD items
          return {
            shape: Array.isArray(input?.decisions) && Array.isArray(input?.cards),
            complete: ds.length <= MR.MAX_DECISION_SUGGESTIONS && cs.length <= MR.MAX_CARD_SUGGESTIONS,
            grounded: keptCount === ds.length + cs.length,
          };
        },
      },
      {
        key: "update",
        label: "Projektuppdatering",
        build: (p) => {
          const u = p.update;
          const content = U.updateDraftPrompt({ project: p.title, since: null, doneCards: u.doneCards, decisions: u.decisions, newPeople: u.newPeople.map((n) => n.split(" ")[0]), status: u.status, neededSkills: u.neededSkills });
          return { max_tokens: 400, system: U.UPDATE_DRAFT_SYSTEM, content, material: content };
        },
        check: (_input, text, p, built) => {
          const t = (text ?? "").trim();
          const n = sentences(t);
          // Every figure in the draft must be in the material ("Hitta inte på siffror").
          const figures = t.match(/\d+/g) ?? [];
          return { shape: t.length > 0, complete: n >= 2 && n <= 4 && noMarkup(t), grounded: figures.every((f) => built.material.includes(f)) };
        },
      },
      {
        key: "estimate",
        label: "Tidsuppskattning",
        build: (p) => {
          const c = p.card;
          const content = wrapUntrusted("uppgiften", "Uppgift: " + c.title + (c.description ? "\n\nBeskrivning: " + c.description : ""));
          return { max_tokens: 200, system: E.TASK_ESTIMATE_SYSTEM, content, material: content };
        },
        check: (_input, text) => {
          let parsed = null;
          try { parsed = JSON.parse((text ?? "").trim()); } catch {}
          const ok = !!parsed && typeof parsed.hours === "number" && ["low", "medium", "high"].includes(parsed.confidence) && typeof parsed.reasoning === "string";
          return { shape: ok, complete: ok && parsed.hours > 0 && parsed.hours < 200, grounded: ok };
        },
      },
      {
        key: "followUp",
        label: "Drömguidens följdfråga",
        build: (p) => {
          const g = p.guide;
          const dreamContext = g.area !== "dream" && g.dream ? `Drömmen: ${g.dream}\n` : "";
          const content = `Fråga: ${guideQuestions[g.area]}\n${wrapUntrusted("svaret", `${dreamContext}Svar: ${g.answer}`)}`;
          return { max_tokens: 200, system: G.GUIDE_FOLLOW_UP_SYSTEM, content, material: content };
        },
        check: (_input, text) => {
          const t = (text ?? "").trim();
          const none = t.replace(/[^\p{L}]/gu, "").toUpperCase() === G.NO_FOLLOW_UP;
          const oneQuestion = (t.match(/\?/g) ?? []).length === 1 && t.length <= 300;
          return { shape: none || oneQuestion, complete: none || (oneQuestion && noMarkup(t)), grounded: none || oneQuestion };
        },
      },
      {
        key: "sdg",
        label: "Globala mål",
        // suggestSdgGoals in lib/claude.ts: the text is the project's own description.
        build: (p) => {
          const text = `${p.title}\n\n${p.about}`;
          return { max_tokens: 256, system: SDG.SDG_SUGGESTION_SYSTEM, content: wrapUntrusted("texten", text), material: text };
        },
        check: (_input, text) => {
          // The app runs JSON.parse on the raw text: a code fence fails it.
          let parsed = null;
          try { parsed = JSON.parse((text ?? "").trim()); } catch {}
          const goals = Array.isArray(parsed?.suggested_sdgs) ? parsed.suggested_sdgs : null;
          const reasoning = typeof parsed?.reasoning === "string" ? parsed.reasoning.trim() : "";
          const swedish = /[åäö]/i.test(reasoning) || /\b(och|att|för|som|med)\b/i.test(reasoning);
          return {
            shape: !!goals,
            complete: !!goals && goals.length >= 1 && goals.length <= 5 && !!reasoning && swedish,
            grounded: !!goals && goals.every((n) => Number.isInteger(n) && n >= 1 && n <= 17),
          };
        },
      },
      {
        key: "about",
        label: "Presentationstext",
        // draftAboutText in ide/actions.ts, for a project with only its own text.
        build: (p) => {
          const context = [`Projektnamn: ${p.title}`, `Nuvarande beskrivning: ${p.about}`].join("\n");
          return { max_tokens: 1500, system: AB.ABOUT_DRAFT_PROMPT, tool: AB.ABOUT_DRAFT_TOOL, content: wrapUntrusted("projektets material", context), material: context };
        },
        check: (input, _text, _p, built) => {
          const summary = typeof input?.summary === "string" ? input.summary.trim() : "";
          const paragraphs = Array.isArray(input?.paragraphs) ? input.paragraphs.filter((x) => typeof x === "string" && x.trim()) : [];
          const body = paragraphs.join(" ");
          return {
            shape: !!summary && paragraphs.length > 0,
            complete: summary.length >= 60 && summary.length <= 150 && paragraphs.length >= 3 && paragraphs.length <= 4 && words(body) >= 120 && words(body) <= 250,
            grounded: !!summary && figuresIn(`${summary} ${body}`, built.material),
          };
        },
      },
      {
        key: "nextCards",
        label: "Nästa uppgifter",
        // runNextCardsJob in lib/projectAgents.ts.
        build: (p) => {
          const cards = existingCards(p);
          const content = [
            `Projekt: ${p.title}`,
            wrapUntrusted("Om projektet", p.about || "(ingen beskrivning)"),
            `Öppna steg i fasen (stepKey: namn):\n${openSteps.map((s) => `- ${s.key}: ${s.label}`).join("\n")}`,
            wrapUntrusted("Projektets uppgifter hittills", cards.length ? cards.map((c) => `- ${c}`).join("\n") : "(inga)"),
          ].join("\n\n");
          return { max_tokens: 1200, system: NC.CARDS_SYSTEM, tool: NC.CARDS_TOOL, content, material: content };
        },
        check: (input, _text, p, built) => {
          const raw = Array.isArray(input?.cards) ? input.cards : null;
          const kept = AR.coerceNextCards(input, openSteps.map((s) => s.key), existingCards(p));
          return {
            shape: !!raw,
            complete: !!raw && raw.length >= 1 && raw.length <= AR.MAX_NEXT_CARD_SUGGESTIONS && kept.length === raw.length,
            grounded: !!raw && raw.length > 0 && raw.every((c) => figuresIn(`${c?.title ?? ""} ${c?.detail ?? ""}`, built.material)),
          };
        },
      },
    ];
  });
}
