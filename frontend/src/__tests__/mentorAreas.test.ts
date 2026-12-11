import { isMentorArea, MENTORS_PER_ASK, pickMentors, suggestedMentorArea } from "@/lib/mentorAreas";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";

const m = (id: string, userId = `u-${id}`) => ({ id, userId });

describe("mentorAreas", () => {
  it("suggests a real area for every card category, and a default without one", () => {
    for (const cat of CATEGORY_ORDER) expect(isMentorArea(suggestedMentorArea(cat))).toBe(true);
    expect(isMentorArea(suggestedMentorArea(null))).toBe(true);
    expect(suggestedMentorArea("teknik")).toBe("Teknik");
  });

  it("rejects areas outside the list", () => {
    expect(isMentorArea("Teknik")).toBe(true);
    expect(isMentorArea("Hacking")).toBe(false);
  });

  it("asks at most three, in order", () => {
    const picked = pickMentors([m("a"), m("b"), m("c"), m("d")], { excludeUserIds: [], pendingMentorIds: [] });
    expect(picked.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(MENTORS_PER_ASK).toBe(3);
  });

  it("leaves out project members, the asker and mentors already asked", () => {
    const picked = pickMentors([m("a"), m("b"), m("c"), m("d"), m("e")], {
      excludeUserIds: ["u-a", "u-c"],
      pendingMentorIds: ["b"],
    });
    expect(picked.map((x) => x.id)).toEqual(["d", "e"]);
  });
});
