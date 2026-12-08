import { buildDigestEmail } from "@/lib/digestEmail";

const base = "https://goodtribes.org";

describe("buildDigestEmail", () => {
  it("is Swedish and counts the updates", () => {
    const one = buildDigestEmail({ name: "Anna", base, notifications: [{ title: "Nytt kort", body: null, url: "/projects/a" }] });
    expect(one.subject).toBe("Veckan på GoodTribes: 1 ny händelse");
    expect(one.html).toContain("Hej Anna!");
    expect(one.html).toContain(`href="${base}/projects/a"`);
    const two = buildDigestEmail({ name: null, base, notifications: [{ title: "a", body: null, url: null }, { title: "b", body: null, url: null }] });
    expect(two.subject).toBe("Veckan på GoodTribes: 2 nya händelser");
    expect(two.html).toContain("Hej!");
  });

  it("escapes what users wrote and links only within the site", () => {
    const { html } = buildDigestEmail({
      name: "<b>Eve</b>",
      base,
      notifications: [{ title: "<img src=x onerror=alert(1)>", body: "\"citat\"", url: "javascript:alert(1)" }],
    });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Eve");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("&quot;citat&quot;");
  });
});
