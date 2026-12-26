import { execFileSync } from "child_process";
import { readFileSync } from "fs";

// Whoever only follows a project has a ProjectMember row too (role FOLLOWER),
// but isn't on the team: a count of a project's members leaves them out.
// Organisations have no followers among their members.
const ORGANISATIONS = ["src/app/[locale]/my-goodtribes/FindTab.tsx"];

it("never counts followers as a project's members", () => {
  const files = execFileSync("git", ["ls-files", "-z", "src"], { encoding: "utf8" }).split("\0").filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
  const bare = files.filter((f) => /_count: \{ select: \{[^}]*\bmembers: true/.test(readFileSync(f, "utf8")));
  expect(bare.filter((f) => !ORGANISATIONS.includes(f))).toEqual([]);
});
