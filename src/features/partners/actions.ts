"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { PartnerType, AgreementStatus } from "./types";

export interface PartnersActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

export async function createPartner(input: {
  partnerType: PartnerType;
  name: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  defaultCommissionRate?: number;
}): Promise<PartnersActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("partners").rpc("create_partner", {
    p_partner_type: input.partnerType,
    p_name: input.name,
    p_contact_name: input.contactName || null,
    p_contact_email: input.contactEmail || null,
    p_contact_phone: input.contactPhone || null,
    p_default_commission_rate: input.defaultCommissionRate ?? 0,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Partner." };
  }

  revalidatePath("/partners");
  return { success: true, id: data };
}

export async function createUniversity(input: {
  name: string;
  country?: string;
  website?: string;
  contactEmail?: string;
}): Promise<PartnersActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("partners").rpc("create_university", {
    p_name: input.name,
    p_country: input.country || null,
    p_website: input.website || null,
    p_contact_email: input.contactEmail || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this University." };
  }

  revalidatePath("/partners/universities");
  return { success: true, id: data };
}

export async function createAgreement(input: {
  partnerId?: string;
  universityId?: string;
  title: string;
  commissionRate: number;
  startDate: string;
  endDate?: string;
  terms?: string;
}): Promise<PartnersActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("partners").rpc("create_agreement", {
    p_partner_id: input.partnerId || null,
    p_university_id: input.universityId || null,
    p_title: input.title,
    p_commission_rate: input.commissionRate,
    p_start_date: input.startDate,
    p_end_date: input.endDate || null,
    p_terms: input.terms || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Agreement." };
  }

  if (input.partnerId) revalidatePath(`/partners/${input.partnerId}`);
  if (input.universityId) revalidatePath(`/partners/universities/${input.universityId}`);
  return { success: true, id: data };
}

export async function updateAgreementStatus(
  agreementId: string,
  newStatus: AgreementStatus,
  revalidateTarget: string,
): Promise<PartnersActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("partners").rpc("update_agreement_status", {
    p_agreement_id: agreementId,
    p_new_status: newStatus,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(revalidateTarget);
  return { success: true };
}
