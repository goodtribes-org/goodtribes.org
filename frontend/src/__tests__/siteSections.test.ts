import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
import { existsSync } from "fs";
import { join } from "path";
import { activeTab, DISCOVER_TABS, sectionFor, SITE_SECTIONS } from "../lib/siteSections";

// Upptäck and Förverkliga (#1117): the pages, and which of the two is marked where.
describe("siteSections", () => {
  it("has a page and a name in both languages for every link", () => {
    expect(DISCOVER_TABS.map((t) => t.href)).toEqual(["/projects", "/challenges", "/org", "/hall-of-impact"]);
    for (const { href } of [...DISCOVER_TABS, ...SITE_SECTIONS]) expect(existsSync(join(__dirname, "../app/[locale]", href, "page.tsx"))).toBe(true);
    for (const m of [sv, en]) {
      for (const tab of DISCOVER_TABS) expect((m.DiscoverTabs as Record<string, string>)[tab.labelKey]).toBeTruthy();
      for (const s of SITE_SECTIONS) expect((m.Nav as Record<string, string>)[s.key]).toBeTruthy();
    }
  });

  it.each([
    ["/projects", "discover"], ["/search", "discover"], ["/ideas/given/1", "discover"], ["/org/hrb", "discover"], ["/org/new", "discover"], ["/challenges/vad-ar-din-drom", "discover"],
    ["/forverkliga", "realize"], ["/projects/new", "realize"], ["/projects/new/samtal/1", "realize"], ["/lana-en-ide/kartan", "realize"],
    ["/", null], ["/utlysningar/x", null], ["/projects/infos-datordonation", null], ["/projects/newtown", null], ["/my-goodtribes", null], ["/organisation", null],
  ])("%s belongs to %s", (path, section) => {
    expect(sectionFor(path)).toBe(section);
  });

  it("marks a row's page only on the page itself", () => {
    expect(activeTab("/org")?.key).toBe("orgs");
    expect(activeTab("/projects/infos-datordonation")).toBeNull();
  });
});
