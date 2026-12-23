import { figureLabel, headlineFigure, pickFigures } from "../lib/resultFigures";

const plain = (s: string) => s.replace(/\s/g, " ");

describe("the figures on the results page", () => {
  it("keeps what is uncertain about a number", () => {
    expect(plain(headlineFigure(25000, "AT_LEAST", "sv", "Ca"))).toBe("25 000+");
    expect(plain(headlineFigure(20000, "APPROXIMATE", "sv", "Ca"))).toBe("Ca 20 000");
    expect(headlineFigure(340, "EXACT", "sv", "Ca")).toBe("340");
  });

  it("puts people and things before money, and otherwise keeps the order", () => {
    const r = (metricUnit: string | null, metricValue: number) => ({ metricUnit, metricValue });
    expect(pickFigures([r("datorer", 1), r("kr", 2), r(null, 3), r("ton", 4)], 3).map((x) => x.metricValue)).toEqual([1, 3, 4]);
    expect(pickFigures([r("kr", 2)], 3)).toHaveLength(1);
  });

  it("says what is counted, in one sentence", () => {
    expect(figureLabel(null, "Frivilliga som hjälpt till. Räknat sedan start.")).toBe("Frivilliga som hjälpt till");
    expect(figureLabel("familjer", "Familjer som genomfört hämtning")).toBe("Familjer som genomfört hämtning");
    expect(figureLabel("st", "Lagade cyklar")).toBe("st, lagade cyklar");
    expect(figureLabel("ton", "")).toBe("ton");
  });
});
