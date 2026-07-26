/**
 * Marketing CRM (Milestone 12) — Campaigns are master data entered by
 * marketing staff. Lead Attribution is modeled as additive UTM/
 * campaign_id columns directly on crm.leads (migration 076), not a
 * separate attribution table — see that migration's own header comment.
 */

export type CampaignChannel = "facebook" | "tiktok" | "google" | "email" | "event" | "referral" | "other";
export type CampaignStatus = "draft" | "active" | "paused" | "completed";

export interface Campaign {
  id: string;
  name: string;
  channel: CampaignChannel;
  utmCampaign: string | null;
  status: CampaignStatus;
  budget: number | null;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  createdAt: string;
}

export const CAMPAIGN_CHANNEL_LABEL: Record<CampaignChannel, string> = {
  facebook: "Facebook",
  tiktok: "TikTok",
  google: "Google",
  email: "Email",
  event: "Event",
  referral: "Referral",
  other: "Other",
};

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  draft: "Draft",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

export const CAMPAIGN_STATUS_BADGE_VARIANT: Record<
  CampaignStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  draft: "neutral",
  active: "success",
  paused: "warning",
  completed: "info",
};
