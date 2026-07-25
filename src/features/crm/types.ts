/**
 * CRM domain types — Phase 2, first slice (Lead → Opportunity). Mirrors
 * crm.leads / crm.opportunities (migration 012) in camelCase for the
 * application layer; queries.ts is the only place that translates between
 * the two shapes.
 */

export type LeadSource =
  | "facebook"
  | "tiktok"
  | "google"
  | "referral"
  | "walk_in"
  | "event"
  | "partner"
  | "other";

export type LeadStatus = "new" | "contacted" | "consultation" | "qualified" | "closed_lost" | "archived";

export interface Lead {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  source: LeadSource;
  status: LeadStatus;
  closedLostReason: string | null;
  assignedTo: string | null;
  notes: string | null;
  tags: string[];
  nextFollowUpAt: string | null;
  createdAt: string;
}

export type OpportunityStatus = "open" | "proposal" | "negotiation" | "verbal_agreement" | "won" | "lost";

export interface Opportunity {
  id: string;
  leadId: string | null;
  name: string;
  status: OpportunityStatus;
  estimatedValue: number | null;
  currency: string;
  probability: number;
  assignedTo: string | null;
  expectedCloseDate: string | null;
  notes: string | null;
  createdAt: string;
}

/**
 * Lead Status display labels — SRS-006 §13: "color is a supporting signal
 * only, status must always carry a text label." Kept here, next to the
 * type, so a new status value can't be added without a reviewer noticing
 * the label map also needs updating.
 */
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  consultation: "In Consultation",
  qualified: "Qualified",
  closed_lost: "Closed Lost",
  archived: "Archived",
};

export const LEAD_STATUS_BADGE_VARIANT: Record<LeadStatus, "neutral" | "info" | "primary" | "success" | "danger"> = {
  new: "neutral",
  contacted: "info",
  consultation: "info",
  qualified: "success",
  closed_lost: "danger",
  archived: "neutral",
};

export const OPPORTUNITY_STATUS_LABEL: Record<OpportunityStatus, string> = {
  open: "Open",
  proposal: "Proposal",
  negotiation: "Negotiation",
  verbal_agreement: "Verbal Agreement",
  won: "Won",
  lost: "Lost",
};

export const OPPORTUNITY_STATUS_BADGE_VARIANT: Record<
  OpportunityStatus,
  "neutral" | "info" | "primary" | "success" | "danger"
> = {
  open: "neutral",
  proposal: "info",
  negotiation: "info",
  verbal_agreement: "primary",
  won: "success",
  lost: "danger",
};

/** The four non-terminal stages a Card can be dragged/moved between on the Pipeline Board — Won/Lost each have their own dedicated action instead. */
export const OPEN_OPPORTUNITY_STATUSES: OpportunityStatus[] = [
  "open",
  "proposal",
  "negotiation",
  "verbal_agreement",
];
