import { pickJoinRequestRecipients } from "@/lib/joinRequestRecipients";

// #645: a project only agents lead would hide join requests from every person.
describe("who hears about a join request", () => {
  const agents = new Set(["agent-idea", "agent-coach"]);
  const admins = ["admin-1", "admin-2"];

  it("the people who lead it, never the agents among them", () => {
    expect(pickJoinRequestRecipients(["niklas", "agent-idea"], agents, admins)).toEqual(["niklas"]);
  });

  it("the site admins when only agents lead it", () => {
    expect(pickJoinRequestRecipients(["agent-idea"], agents, admins)).toEqual(admins);
    expect(pickJoinRequestRecipients([], agents, admins)).toEqual(admins);
  });

  it("each person once", () => {
    expect(pickJoinRequestRecipients(["anna", "anna"], agents, admins)).toEqual(["anna"]);
  });
});
