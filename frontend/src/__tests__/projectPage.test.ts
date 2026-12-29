import { projectColor } from "@/lib/projectColor";
import { isProjectPage } from "@/lib/projectPagePath";
import { storyParts, storySays } from "@/lib/storyParts";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test("white text is readable on every project colour", () => {
  for (let goal = 0; goal <= 17; goal++) expect(1.05 / (luminance(projectColor([goal])) + 0.05)).toBeGreaterThanOrEqual(4.5);
  expect(projectColor([])).toBe("#12486C");
});

test("the sky is for the project's own pages, not the work rooms", () => {
  for (const p of ["/projects/infos", "/projects/infos/stod", "/projects/newton", "/projects/infos/faq/", "/projects/infos/uppdateringar", "/projects/infos/uppdateringar/abc"]) expect(isProjectPage(p)).toBe(true);
  for (const p of ["/projects", "/projects/new", "/projects/infos/tasks", "/projects/infos/arbetsyta", "/projects/infos/updates/new", "/ideas/1"]) expect(isProjectPage(p)).toBe(false);
});

describe("storyParts", () => {
  test("puts the words after the first section", () => {
    expect(storyParts("<h2>A</h2><p>x</p><h2>B</h2><p>y</p>", "dröm")).toEqual({ before: "<h2>A</h2><p>x</p>", after: "<h2>B</h2><p>y</p>" });
    expect(storyParts("ett\n\n## B\n\ntvå", "dröm")).toEqual({ before: "ett\n\n", after: "## B\n\ntvå" });
    expect(storyParts("<p>x</p><p>y</p>", "dröm")).toEqual({ before: "<p>x</p>", after: "<p>y</p>" });
  });
  test("doesn't say the dream twice when it is the first section", () => {
    expect(storyParts("<h3>Drömmen</h3><p>Ren &amp; fri.</p><h3>För vem</h3><p>y</p>", "Ren & fri.")).toEqual({ before: "", after: "<h3>För vem</h3><p>y</p>" });
  });
  test("never cuts inside a wrapper", () => {
    const html = "<div><h2>A</h2><p>x</p><h2>B</h2></div>";
    expect(storyParts(html, "dröm")).toEqual({ before: "", after: html });
  });
  test("leaves the text whole without words to place", () => {
    expect(storyParts("<p>x</p>", null)).toEqual({ before: "<p>x</p>", after: "" });
  });
});

test("storySays hears the same words through the markup", () => {
  expect(storySays("<h3>Varför du</h3><p>Jag har <b>sett</b> det.</p>", "Jag har sett det.")).toBe(true);
  expect(storySays(null, "Jag har sett det.")).toBe(false);
});
