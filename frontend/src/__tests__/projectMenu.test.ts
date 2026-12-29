import { execFileSync } from "node:child_process";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
import { findPage, pagesFor, pathInProject, ROOMS, type RoomKey } from "../lib/projectMenu";

// Ett projekt, en plats (#1073).
const room = (path: string) => findPage(path)?.room.key ?? null;
const visitor = { lead: false, loggedIn: false, commercial: false };
const get = (key: RoomKey) => ROOMS.find((r) => r.key === key)!;

describe("the project's one menu", () => {
  it("puts every page of a project in a room", () => {
    const files = execFileSync("git", ["ls-files", "--", ":(literal)src/app/[locale]/projects/[slug]"], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith("/page.tsx"));
    const paths = files.map((f) => f.replace(/^.*?\/projects\/\[slug\]/, "").replace(/\/\([a-z]+\)/g, "").replace(/\/page\.tsx$/, ""));
    expect(paths.length).toBeGreaterThan(50);
    // Whole pages of their own, outside the frame.
    const alone = ["/presentation", "/borja", "/beratta"];
    expect(paths.filter((p) => !findPage(p) && !alone.includes(p))).toEqual([]);
  });

  it("finds the room from the address", () => {
    expect(room("")).toBe("home");
    expect(room("/tasks")).toBe("tasks");
    expect(room("/moten/abc")).toBe("tasks");
    expect(room("/ide")).toBe("journey");
    expect(room("/idea-sessions")).toBe("docs");
    expect(room("/impact")).toBe("journey");
    expect(room("/impact-model")).toBe("docs");
    expect(room("/wiki/start")).toBe("docs");
    expect(room("/tokens")).toBe("team");
    expect(room("/finns-inte")).toBeNull();
  });

  it("reads the address inside the right project only", () => {
    expect(pathInProject("/projects/p", "p")).toBe("");
    expect(pathInProject("/projects/p/wiki/a", "p")).toBe("/wiki/a");
    expect(pathInProject("/projects/pa", "p")).toBeNull();
  });

  it("offers a visitor only pages that open for them", () => {
    expect(pagesFor(get("journey"), visitor).map((p) => p.path)).toEqual(["/arbetsyta", "/tidslinje", "/impact"]);
    expect(pagesFor(get("journey"), { ...visitor, loggedIn: true })).toHaveLength(9);
    expect(pagesFor(get("settings"), visitor)).toEqual([]);
    expect(pagesFor(get("money"), visitor).map((p) => p.path)).not.toContain("/profit-distribution");
    // Every room but the leads' two leads somewhere for everyone.
    for (const r of ROOMS) if (!["home", "waiting", "settings"].includes(r.key)) expect(pagesFor(r, visitor).length).toBeGreaterThan(0);
  });

  it("has words for every room and page in both languages", () => {
    for (const m of [sv, en] as unknown as { OnePlace: { room: Record<string, string>; page: Record<string, string> } }[]) {
      for (const r of ROOMS) {
        if (r.key !== "home") expect(m.OnePlace.room[r.key]).toBeTruthy();
        for (const p of r.pages) if (p.label && !p.label.startsWith("phase_")) expect(m.OnePlace.page[p.label]).toBeTruthy();
      }
    }
  });
});
