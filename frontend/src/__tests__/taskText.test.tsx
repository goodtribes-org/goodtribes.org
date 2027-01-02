import { hasTaskText } from "@/components/TaskText";

describe("hasTaskText", () => {
  it("counts only words, so an emptied editor shows nothing", () => {
    expect([null, undefined, "", "<p></p>", "<p>&nbsp;</p>"].map(hasTaskText)).toEqual([false, false, false, false, false]);
    expect(["Slå upp infos.se.", "<p><strong>Klart när</strong> du har svarat.</p>"].map(hasTaskText)).toEqual([true, true]);
  });
});
