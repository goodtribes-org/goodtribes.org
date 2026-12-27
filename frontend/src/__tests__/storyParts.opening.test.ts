import { sameWords, withoutOpening } from "@/lib/storyParts";

const dream = "Grannar stänger sin gata, och barnen får leka.";

describe("withoutOpening", () => {
  it("leaves out a first paragraph the card already says, in HTML and markdown", () => {
    expect(withoutOpening(`<p>${dream}</p><p>Vi börjar i maj.</p>`, dream)).toBe("<p>Vi börjar i maj.</p>");
    expect(withoutOpening(`${dream}\n\nVi börjar i maj.`, dream)).toBe("Vi börjar i maj.");
  });
  it("leaves everything else as it was written", () => {
    const other = `<p>Vi är fyra grannar.</p><p>${dream}</p>`;
    expect(withoutOpening(other, dream)).toBe(other);
    expect(withoutOpening(`<p>${dream}</p>`, dream)).toBe(`<p>${dream}</p>`);
    expect(withoutOpening(`${dream}\n\nMer.`, null)).toBe(`${dream}\n\nMer.`);
    expect(withoutOpening(`<h2>Drömmen</h2><p>${dream}</p>`, dream)).toBe(`<h2>Drömmen</h2><p>${dream}</p>`);
  });
});

it("sees the same words whatever the quotes and the full stop", () => {
  expect(sameWords(`”${dream}”`, dream.slice(0, -1))).toBe(true);
  expect(sameWords(dream, "Något annat")).toBe(false);
  expect(sameWords(null, null)).toBe(false);
});
