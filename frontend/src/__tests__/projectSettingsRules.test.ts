import { readPart } from "../lib/projectSettingsRules";

const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const clean = (html: string) => html.replace(/<script>.*<\/script>/g, "");

describe("readPart", () => {
  it("only names the fields that were sent, so nothing else is emptied", () => {
    expect(readPart("text", form({ title: " Laga " }), clean)).toEqual({ title: "Laga" });
    expect(readPart("text", form({ title: "Laga", slogan: "", description: "<p>Hej</p><script>x</script>" }), clean)).toEqual({ title: "Laga", slogan: null, description: "<p>Hej</p>" });
    expect(readPart("about", form({ category: "Miljö" }), clean)).toEqual({ category: "Miljö" });
    expect(readPart("pictures", form({}), clean)).toEqual({});
  });
  it("wants a name", () => expect(readPart("text", form({ title: "  " }), clean)).toBeNull());
  it("ignores fields of other parts", () => expect(readPart("text", form({ title: "Laga", category: "Miljö", imageUrl: "/x.png" }), clean)).toEqual({ title: "Laga" }));
  it("never empties the project's own picture, and only takes safe addresses", () => {
    expect(readPart("pictures", form({ imageUrl: "", coverImageUrl: "", logoUrl: "javascript:alert(1)" }), clean)).toEqual({ coverImageUrl: null, logoUrl: null });
    expect(readPart("pictures", form({ imageUrl: "//evil.example/x.png" }), clean)).toEqual({});
    expect(readPart("pictures", form({ imageUrl: "/storage/a.png" }), clean)).toEqual({ imageUrl: "/storage/a.png" });
  });
  it("reads unticked goals as none, but only when the group is there", () => {
    expect(readPart("about", form({ hasGoals: "1" }), clean)).toEqual({ sdgGoals: [] });
    expect(readPart("about", form({ hasGoals: "1", sdgGoals: ["4", "99", "x"], tags: "laga, , låna" }), clean)).toEqual({ sdgGoals: [4], tags: ["laga", "låna"] });
  });
});
