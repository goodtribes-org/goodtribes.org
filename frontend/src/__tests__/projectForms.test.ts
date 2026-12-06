const updateMany = jest.fn();
jest.mock("../lib/prisma", () => ({ prisma: { projectFormResponse: { updateMany: (a: unknown) => updateMany(a) } } }));

import { contactCutoff, containsLink, eraseOldContactData, isEmail, newFormSlug, parseQuestions, validateAnswers, type FormQuestion } from "../lib/projectForms";

const questions: FormQuestion[] = [
  { id: "name", label: "Vad heter din förening?", type: "text", required: true },
  { id: "story", label: "Berätta", type: "longtext", required: false },
  { id: "age", label: "Ålder", type: "choice", options: ["Under 18", "18–64", "65+"], required: false },
  { id: "help", label: "Hjälpa till med", type: "multi", options: ["Bära", "Baka", "Sälja"], required: false },
];

describe("parseQuestions", () => {
  it("keeps well-formed questions and drops the rest", () => {
    const out = parseQuestions([{ id: "a", label: " Fråga ", type: "longtext", required: true }, { id: "b", label: "" }, "junk", null]);
    expect(out).toEqual([{ id: "a", label: "Fråga", type: "longtext", required: true }]);
  });

  it("turns a choice with fewer than two options into a short text", () => {
    expect(parseQuestions([{ id: "a", label: "Val", type: "choice", options: ["Bara ett", " ", "Bara ett"] }])).toEqual([{ id: "a", label: "Val", type: "text", required: false }]);
  });

  it("gives duplicate or missing ids a fresh one and defaults unknown types to text", () => {
    const out = parseQuestions([{ id: "x", label: "A" }, { id: "x", label: "B", type: "weird" }, { label: "C" }]);
    expect(new Set(out.map((q) => q.id)).size).toBe(3);
    expect(out[1].type).toBe("text");
  });

  it("returns nothing for something that isn't a list", () => {
    expect(parseQuestions({ label: "A" })).toEqual([]);
  });
});

describe("validateAnswers", () => {
  it("keeps only known questions and trims text", () => {
    const res = validateAnswers(questions, { name: " Infos ", age: "65+", help: ["Baka", "Baka"], other: "ignored" });
    expect(res).toEqual({ answers: { name: "Infos", age: "65+", help: ["Baka"] } });
  });

  it("requires required questions", () => {
    expect(validateAnswers(questions, { name: "  " })).toEqual({ error: "required", questionId: "name" });
  });

  it("refuses options that weren't offered", () => {
    expect(validateAnswers(questions, { name: "A", age: "100" })).toEqual({ error: "invalid", questionId: "age" });
    expect(validateAnswers(questions, { name: "A", help: ["Simma"] })).toEqual({ error: "invalid", questionId: "help" });
  });

  it("refuses links in text answers", () => {
    expect(validateAnswers(questions, { name: "A", story: "Köp här https://spam.example" })).toEqual({ error: "link", questionId: "story" });
    expect(validateAnswers(questions, { name: "www.spam.example" })).toEqual({ error: "link", questionId: "name" });
  });
});

describe("spam and contact rules", () => {
  it("finds web addresses, not every dot", () => {
    expect(containsLink("se http://x.se")).toBe(true);
    expect(containsLink("WWW.x.se")).toBe(true);
    expect(containsLink("Vi ses kl. 18.30 på Folkets hus.")).toBe(false);
  });

  it("checks e-mail addresses loosely", () => {
    expect(isEmail("anna@example.se")).toBe(true);
    expect(isEmail("anna@example")).toBe(false);
    expect(isEmail("anna example.se")).toBe(false);
  });

  it("makes unguessable public codes", () => {
    const a = newFormSlug();
    expect(a).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(newFormSlug()).not.toBe(a);
  });
});

describe("eraseOldContactData", () => {
  it("erases name and e-mail older than 12 months and keeps the answer", async () => {
    updateMany.mockResolvedValue({ count: 2 });
    const now = new Date("2026-12-06T12:00:00Z");
    expect(await eraseOldContactData(now)).toBe(2);
    const arg = updateMany.mock.calls[0][0];
    expect(arg.where.createdAt).toEqual({ lt: contactCutoff(now) });
    expect(contactCutoff(now).toISOString()).toBe("2025-12-06T12:00:00.000Z");
    expect(arg.where.personalDataErasedAt).toBeNull();
    expect(arg.data).toEqual({ name: null, email: null, consentAt: null, personalDataErasedAt: now });
    expect(arg.data).not.toHaveProperty("answers");
  });
});
