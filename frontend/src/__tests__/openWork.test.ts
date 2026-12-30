jest.mock("../lib/featureFlags", () => ({}));
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/projectVisibility", () => ({}));

import { readFileSync } from "fs";
import { join } from "path";
import { pollsFor, proposalsFor, readerFor, threadsFor } from "@/lib/openWork";

const from = new Date("2027-02-01");
const before = new Date("2027-01-31"), after = new Date("2027-02-02");

it("reads what is written from the day on; the team reads all", () => {
  expect([before, from, after].map(readerFor(false, from).reads)).toEqual([false, true, true]);
  expect([before, after].map(readerFor(false, null).reads)).toEqual([false, false]);
  expect([before, after].map(readerFor(true, null).reads)).toEqual([true, true]);
});

it("shows nothing by mistake when nothing is open", () => {
  const closed = readerFor(false, null);
  expect(proposalsFor(closed, null, false)).toEqual({ id: { in: [] } });
  expect(proposalsFor(closed, "me", false)).toEqual({ OR: [{ authorId: "me" }] });
  expect(threadsFor(closed, false)).toBeNull();
  expect(pollsFor(closed)).toEqual({ decision: null, gateDecision: null });
});

it("no page decides on its own who reads a decision's reasons", () => {
  for (const f of ["lib/decisions.ts", "lib/projectTimeline.ts", "components/beslut/DecisionsPage.tsx", "components/beslut/PollsRoom.tsx", "lib/pendingWork.ts", "components/dokument/DocTop.tsx", "components/DocumentComments.tsx"])
    expect(readFileSync(join(__dirname, "..", f), "utf8")).toContain("workReader(");
});
