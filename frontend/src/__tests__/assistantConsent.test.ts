// The consent page gives exactly what the member chose, or nothing (#1071).
const createAuthCode = jest.fn(async (_: { scope: string }) => "kod");
let flag = true;
jest.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));
jest.mock("../auth", () => ({ auth: async () => ({ user: { id: "niklas" } }) }));
jest.mock("../lib/featureFlags", () => ({ isFeatureEnabled: async () => flag }));
jest.mock("../lib/assistantOAuth", () => ({ findClient: async () => ({ id: "c", redirectUris: ["https://x.se/cb"] }), createAuthCode: (p: { scope: string }) => createAuthCode(p) }));

import { answerAssistant } from "@/app/[locale]/oauth/authorize/actions";

const answer = (scope: string) => answerAssistant({ clientId: "c", redirectUri: "https://x.se/cb", codeChallenge: "a".repeat(43), state: null, scope: scope as "HELP", approve: true });
beforeEach(() => createAuthCode.mockClear());

it.each(["READ", "SUGGEST", "HELP"])("%s gives that and nothing else", async (scope) => {
  flag = true;
  await expect(answer(scope)).rejects.toThrow("redirect https://x.se/cb?code=kod");
  expect(createAuthCode).toHaveBeenCalledWith(expect.objectContaining({ scope }));
});
it("HELP while it is switched off gives no code at all", async () => {
  flag = false;
  await expect(answer("HELP")).resolves.toEqual({ helpOff: true });
  expect(createAuthCode).not.toHaveBeenCalled();
});
it("an unknown choice gives no code", async () => {
  await expect(answer("ALLT")).rejects.toThrow("invalid request");
  expect(createAuthCode).not.toHaveBeenCalled();
});
