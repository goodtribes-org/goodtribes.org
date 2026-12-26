import { MAX_ASKS, MAX_TALK, asksSoFar, fixedAnswers, nextFixedAsk, parseCoachAnswer, parseTalk, soundsLikeCrisis, type TalkMsg } from "../lib/dreamTalkRules";

const you = (text: string, said?: TalkMsg["said"]): TalkMsg => ({ from: "you", text, ...(said ? { said } : {}) });
const ask = (a: TalkMsg["ask"]): TalkMsg => ({ from: "coach", text: "?", ask: a });
const dream = "Att äldre i Hässelby ska ha någon att promenera med";

describe("the fixed questions (#984)", () => {
  it("asks who and how it is today, then stops", () => {
    expect(nextFixedAsk([])).toBe("dream");
    const one = [you(dream)];
    expect(nextFixedAsk(one)).toBe("people");
    const two = [...one, ask("people"), you("Min granne")];
    expect(nextFixedAsk(two)).toBe("problem");
    expect(nextFixedAsk([...two, ask("problem"), you("Hon går aldrig ut")])).toBeNull();
  });
  it("asks for more only when the dream is a word or two, at most three questions in all", () => {
    const m = [you("Fred")];
    expect(nextFixedAsk(m)).toBe("more");
    const all = [...m, ask("more"), you("Att barn slipper krig"), ask("people"), you("Barnen"), ask("problem"), you("De är rädda")];
    expect(asksSoFar(all)).toBe(MAX_ASKS);
    expect(nextFixedAsk(all)).toBeNull();
    expect(fixedAnswers(all)).toEqual({ dream: "Fred\nAtt barn slipper krig", people: "Barnen", problem: "De är rädda" });
  });
  it("goes straight to reading back on 'Det räcker så', and leaves 'Vet inte än' out", () => {
    expect(nextFixedAsk([you(dream), ask("people"), you("Det räcker så", "enough")])).toBeNull();
    expect(fixedAnswers([you(dream), ask("people"), you("Vet inte än", "unknown")])).toEqual({ dream });
  });
  it("never makes what stopped the conversation a part of the dream", () => {
    const m: TalkMsg[] = [you("Jag vill dö"), { from: "coach", kind: "crisis", text: "…" }, ask("dream"), you(dream)];
    expect(fixedAnswers(m)).toEqual({ dream });
  });
});

describe("soundsLikeCrisis", () => {
  it.each(["Jag vill inte leva längre", "jag orkar inte finnas", "Ibland tänker jag ta mitt liv", "Jag vill dö", "I want to die", "I think about killing myself", "I don't want to live"])("stops at %s", (s) => expect(soundsLikeCrisis(s)).toBe(true));
  it.each([
    "Att ingen ung människa ska ta sitt liv", "Förebygga självmord bland unga män", "Jag vill leva i en stad med träd",
    "Jag vill döpa om torget", "Min mamma dog och jag vill hjälpa andra som sörjer", "Preventing suicide among young men", "Jag vill leva på min konst",
  ])("doesn't stop at %s", (s) => expect(soundsLikeCrisis(s)).toBe(false));
});

describe("what comes from outside", () => {
  it("rebuilds the conversation field by field", () => {
    expect(parseTalk("x")).toEqual([]);
    expect(parseTalk([{ from: "system", text: "a" }, { from: "you", text: " hej ", kind: "crisis", extra: 1 }, { from: "coach", text: "b", ask: "nope", kind: "ask" }, { from: "you", text: " " }]))
      .toEqual([{ from: "you", text: "hej" }, { from: "coach", text: "b", kind: "ask" }]);
    expect(parseTalk(Array.from({ length: 99 }, () => ({ from: "you", text: "a" })))).toHaveLength(MAX_TALK);
  });
  it("uses the Coach's answer only when it's whole, and never reads back an empty dream", () => {
    expect(parseCoachAnswer(null)).toBeNull();
    expect(parseCoachAnswer({ kind: "publish", reply: "x" })).toBeNull();
    expect(parseCoachAnswer({ kind: "mirror", reply: "x", dream: " " })).toEqual({ kind: "save", reply: "x", known: {} });
    expect(parseCoachAnswer({ kind: "mirror", reply: "x", dream: "d", who: "", now: "n" })).toEqual({ kind: "mirror", reply: "x", known: { dream: "d", problem: "n" } });
  });
});
