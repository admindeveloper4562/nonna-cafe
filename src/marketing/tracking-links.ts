import { CampaignLinkContentIdSchema, CampaignLinkFieldsSchema } from "../../packages/contracts/src";

export function buildCampaignTrackingDestination(input: {
  destinationPath: string;
  source: string;
  medium: string;
  contentId: string;
  campaignId: string;
  expiredOffer?: boolean;
}) {
  const fields = CampaignLinkFieldsSchema.safeParse(input);
  if (!fields.success || !CampaignLinkContentIdSchema.safeParse(input.contentId).success
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(input.campaignId)) return undefined;
  const query = new URLSearchParams({
    utm_source: fields.data.source,
    utm_medium: fields.data.medium,
    utm_campaign: input.campaignId,
    utm_content: input.contentId,
  });
  if (input.expiredOffer) query.set("offer", "expired");
  return `${fields.data.destinationPath}?${query}`;
}
