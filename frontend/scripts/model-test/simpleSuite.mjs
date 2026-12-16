// SUITE=simple for scripts/model-test.mjs (#742): five of the small AI tasks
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
  ]).then(([S, M, U, E, G, MR, AR]) => {
    const list = (xs) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "(inga)");
    const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter((s) => s.trim()).length;
    const noMarkup = (t) => !/^\s*([-*•]|#{1,6}\s|\d+\.)\s/m.test(t) && !/\*\*/.test(t);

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
    ];
  });
}
