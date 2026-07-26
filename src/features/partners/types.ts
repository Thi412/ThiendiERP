/**
 * Partner & University Management (Milestone 11) — a genuinely new
 * module, not a ContractSigned subscriber. Partners and Universities are
 * master/reference data entered directly by staff; Agreements link a
 * Partner and/or a University together with a commission rate and term.
 */

export type PartnerType = "agent" | "referral_source" | "affiliate" | "other";
export type PartyStatus = "active" | "inactive";
export type AgreementStatus = "draft" | "active" | "expired" | "terminated";

export interface Partner {
  id: string;
  partnerType: PartnerType;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  status: PartyStatus;
  defaultCommissionRate: number;
  notes: string | null;
  createdAt: string;
}

export interface University {
  id: string;
  name: string;
  country: string | null;
  website: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  status: PartyStatus;
  notes: string | null;
  createdAt: string;
}

export interface Agreement {
  id: string;
  partnerId: string | null;
  universityId: string | null;
  title: string;
  commissionRate: number;
  startDate: string;
  endDate: string | null;
  status: AgreementStatus;
  terms: string | null;
  createdAt: string;
}

export const PARTNER_TYPE_LABEL: Record<PartnerType, string> = {
  agent: "Agent",
  referral_source: "Referral Source",
  affiliate: "Affiliate",
  other: "Other",
};

export const AGREEMENT_STATUS_LABEL: Record<AgreementStatus, string> = {
  draft: "Draft",
  active: "Active",
  expired: "Expired",
  terminated: "Terminated",
};

export const AGREEMENT_STATUS_BADGE_VARIANT: Record<
  AgreementStatus,
  "neutral" | "info" | "primary" | "success" | "danger" | "warning"
> = {
  draft: "neutral",
  active: "success",
  expired: "warning",
  terminated: "danger",
};
