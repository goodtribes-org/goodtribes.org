// Money never gives a vote (Niklas, 2026-12-25, #982): the "token" campaign,
// which gave Tribe Tokens for a pledge, is closed until it's decided whether
// money may give any say at all. The type stays in the data for campaigns
// that already have it; tokens already given aren't touched.

export const OPEN_CAMPAIGN_TYPES = ["donation", "reward"] as const;

/** Whether a campaign of this type can be started and take support. */
export function isOpenCampaignType(type: string): boolean {
  return (OPEN_CAMPAIGN_TYPES as readonly string[]).includes(type);
}
