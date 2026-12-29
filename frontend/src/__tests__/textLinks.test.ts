import { splitLinks } from "../lib/textLinks";

const links = (s: string) => splitLinks(s).flatMap((p) => p.href ?? []);

describe("splitLinks", () => {
  it("finds addresses and keeps every character of the text", () => {
    const s = "Gå till https://goodtribes.org/sv/projects/new och berätta.\nhttps://goodtribes.org/sv/projects/goodtribes/kommentarer\n\nSlut";
    expect(links(s)).toEqual(["https://goodtribes.org/sv/projects/new", "https://goodtribes.org/sv/projects/goodtribes/kommentarer"]);
    expect(splitLinks(s).map((p) => p.text).join("")).toBe(s);
  });
  it("leaves the sentence's own punctuation outside", () => {
    expect(links("Se https://a.se/b. Eller (https://a.se/c), eller https://a.se/d?")).toEqual(["https://a.se/b", "https://a.se/c", "https://a.se/d"]);
    expect(links("https://sv.wikipedia.org/wiki/Dröm_(film)")).toEqual(["https://sv.wikipedia.org/wiki/Dröm_(film)"]);
  });
  it("links nothing but http and https", () => {
    expect(links("javascript:alert(1) data:text/html,x mejla anna@a.se https://")).toEqual([]);
    expect(splitLinks("Ingen adress")).toEqual([{ text: "Ingen adress" }]);
  });
});
