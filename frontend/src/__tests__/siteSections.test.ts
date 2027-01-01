import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
import { existsSync } from "fs";
import { join } from "path";
import { activeTab, CREATE_TABS, DISCOVER_TABS, sectionFor } from "../lib/siteSections";

// Upptäck and Skapa (#1115): the pages and their order, and which of the two
// is marked where.
describe("siteSections", () => {
  it("opens Upptäck on the tasks and Skapa on telling a dream", () => {
    expect(DISCOVER_TABS.map((t) => t.href)).toEqual(["/micro-tasks", "/projects", "/ideas", "/challenges", "/org", "/hall-of-impact"]);
    expect(CREATE_TABS.map((t) => t.href)).toEqual(["/projects/new", "/lana-en-ide", "/utlysningar", "/how-it-works", "/org/new"]);
  });

  it("has a page and a name in both languages for every link", () => {
    for (const tab of [...DISCOVER_TABS, ...CREATE_TABS]) {
      expect(existsSync(join(__dirname, "../app/[locale]", tab.href, "page.tsx"))).toBe(true);
      expect((sv.DiscoverTabs as Record<string, string>)[tab.labelKey]).toBeTruthy();
      expect((en.DiscoverTabs as Record<string, string>)[tab.labelKey]).toBeTruthy();
    }
  });

  it.each([
    ["/micro-tasks", "discover"], ["/projects", "discover"], ["/search", "discover"],
    ["/ideas/given/1", "discover"], ["/org/hrb", "discover"], ["/challenges/vad-ar-din-drom", "discover"],
    ["/projects/new", "create"], ["/projects/new/samtal/1", "create"], ["/org/new", "create"], ["/utlysningar/x", "create"],
    ["/", null], ["/projects/infos-datordonation", null], ["/projects/newtown", null], ["/my-goodtribes", null], ["/organisation", null],
  ])("%s belongs to %s", (path, section) => {
    expect(sectionFor(path)).toBe(section);
  });

  it("marks a row's page only on the page itself", () => {
    expect(activeTab("/utlysningar")?.key).toBe("calls");
    expect(activeTab("/projects/infos-datordonation")).toBeNull();
    expect(activeTab("/org/new")?.key).toBe("addOrg");
  });
});
