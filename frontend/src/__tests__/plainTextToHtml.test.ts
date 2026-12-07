import { plainTextToHtml } from "@/lib/renderBody";

describe("plainTextToHtml (#507)", () => {
  it("keeps paragraphs and line breaks", () => {
    expect(plainTextToHtml("Första stycket.\nSamma stycke.\n\nAndra stycket.")).toBe("<p>Första stycket.<br>Samma stycke.</p><p>Andra stycket.</p>");
  });
  it("escapes HTML in the text", () => {
    expect(plainTextToHtml('<script>alert("x")</script>')).toBe("<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</p>");
  });
  it("trims and handles empty text", () => {
    expect(plainTextToHtml("\n\n  Hej  \n\n\n")).toBe("<p>Hej</p>");
    expect(plainTextToHtml("   ")).toBe("<p></p>");
  });
});
