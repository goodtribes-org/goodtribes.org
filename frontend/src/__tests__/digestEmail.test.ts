import { buildDigestEmail, reasonText } from "@/lib/digestEmail";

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

describe("weekly tasks in the digest (#709)", () => {
  const base = "https://goodtribes.org";
  const task = { title: "Läs drömmen", projectTitle: "Cykellånet", url: "/projects/cykel?take=c1#forsta-uppgifter", reason: { kind: "skill" as const, skill: "Utbildning" } };
  it("can be a mail of tasks alone, with why each fits", () => {
    const m = buildDigestEmail({ name: "Anna", notifications: [], tasks: [task], base });
    expect(m.subject).toBe("En uppgift som passar dig på GoodTribes");
    expect(m.html).toContain("Du har markerat Utbildning.");
    expect(m.html).toContain(`href="${base}/projects/cykel?take=c1#forsta-uppgifter"`);
    expect(m.html).not.toContain("Se alla notiser");
  });
  it("names a global goal by its Swedish label", () => {
    expect(reasonText({ kind: "sdg", goal: 4 })).toMatch(/^Du har markerat mål 4, .+\.$/);
  });
  it("escapes what members wrote", () => {
    const m = buildDigestEmail({ name: null, notifications: [], tasks: [{ ...task, title: "<img src=x>", projectTitle: "<b>X" }], base });
    expect(m.html).not.toContain("<img");
    expect(m.html).not.toContain("<b>X");
  });
});
