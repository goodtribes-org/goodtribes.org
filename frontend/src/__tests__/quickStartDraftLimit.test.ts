// Snabbstart at the draft limit (#921): the drafts come back to the form, so
// it can show them and keep what the person wrote, instead of a server error.
jest.mock("../auth", () => ({ auth: jest.fn(async () => ({ user: { id: "u1" } })) }));
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("next-intl/server", () => ({ getLocale: jest.fn(async () => "sv") }));
jest.mock("../lib/claude", () => ({}));
jest.mock("../lib/activity", () => ({}));
jest.mock("../lib/github", () => ({ parseProjectInput: () => null }));
jest.mock("../lib/githubSync", () => ({}));
jest.mock("../app/[locale]/projects/[slug]/guide/actions", () => ({ markChecklistDone: jest.fn() }));
jest.mock("../lib/projectVisibility", () => ({
  DraftLimitError: class DraftLimitError extends Error {},
  listOwnDrafts: jest.fn(async () => [{ slug: "a", title: "A" }]),
}));
jest.mock("../lib/createProject", () => ({ createProjectRecord: jest.fn() }));

import { redirect } from "next/navigation";
import { createProject } from "../app/[locale]/projects/new/actions";
import { createProjectRecord } from "../lib/createProject";
import { DraftLimitError } from "../lib/projectVisibility";

const create = createProjectRecord as jest.Mock;

function form() {
  const data = new FormData();
  data.set("title", "Min dröm");
  data.set("founderVeto", "ALWAYS");
  return data;
}

beforeEach(() => jest.clearAllMocks());

test("at the draft limit the drafts are returned and nothing else happens", async () => {
  create.mockRejectedValueOnce(new DraftLimitError());
  await expect(createProject(form())).resolves.toEqual({ draftLimit: [{ slug: "a", title: "A" }] });
  expect(redirect).not.toHaveBeenCalled();
});

test("any other error is still an error", async () => {
  create.mockRejectedValueOnce(new Error("db"));
  await expect(createProject(form())).rejects.toThrow("db");
});

test("the founder's veto choice reaches the new project", async () => {
  create.mockResolvedValueOnce({ id: "p", slug: "min-drom", title: "Min dröm", publishedAt: null });
  await createProject(form());
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ founderVeto: "ALWAYS" }));
  expect(redirect).toHaveBeenCalledWith("/sv/projects/min-drom/ide");
});
