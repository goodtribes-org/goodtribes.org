import { activeDiscoverTab, DISCOVER_TABS } from "../components/DiscoverTabs";

// Upptäck (#685): the lists are the tabs, in the plan's order.
describe("Upptäck's tabs", () => {
  it("are Projekt, Uppgifter, Öppna drömmar, Utmaningar, Låna en idé, Utlysningar and Resultat", () => {
    expect(DISCOVER_TABS.map((t) => t.href)).toEqual(["/projects", "/micro-tasks", "/ideas", "/challenges", "/lana-en-ide", "/utlysningar", "/hall-of-impact"]);
  });

  it("marks the list you're on, and nothing on a page below it", () => {
    expect(activeDiscoverTab("/utlysningar")).toBe("calls");
    expect(activeDiscoverTab("/projects")).toBe("projects");
    expect(activeDiscoverTab("/projects/infos-datordonation")).toBeNull();
    expect(activeDiscoverTab("/search")).toBeNull();
  });
});
