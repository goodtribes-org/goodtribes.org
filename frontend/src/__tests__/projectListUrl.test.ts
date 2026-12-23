import { projectListUrl } from "../lib/projectListUrl";

describe("projectListUrl", () => {
  it("keeps the other choices and starts over from the first page", () => {
    expect(projectListUrl({ q: "läxhjälp", phase: "PILOT", page: "3" }, { behov: "any" })).toBe("/projects?q=l%C3%A4xhj%C3%A4lp&phase=PILOT&behov=any");
  });
  it("drops a choice that is cleared", () => {
    expect(projectListUrl({ phase: "PILOT" }, { phase: undefined })).toBe("/projects");
  });
  it("sets the page only when asked to", () => {
    expect(projectListUrl({ sdg: "4", page: "2" }, { page: "3" })).toBe("/projects?sdg=4&page=3");
  });
});
