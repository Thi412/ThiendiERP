"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { CampaignChannel, CampaignStatus } from "./types";

export interface MarketingActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

export async function createCampaign(input: {
  name: string;
  channel: CampaignChannel;
  utmCampaign?: string;
  budget?: number;
  startDate?: string;
  endDate?: string;
}): Promise<MarketingActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.schema("marketing").rpc("create_campaign", {
    p_name: input.name,
    p_channel: input.channel,
    p_utm_campaign: input.utmCampaign || null,
    p_budget: input.budget ?? null,
    p_start_date: input.startDate || null,
    p_end_date: input.endDate || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Campaign." };
  }

  revalidatePath("/marketing");
  return { success: true, id: data };
}

export async function updateCampaignStatus(
  campaignId: string,
  newStatus: CampaignStatus,
): Promise<MarketingActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("marketing").rpc("update_campaign_status", {
    p_campaign_id: campaignId,
    p_new_status: newStatus,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/marketing");
  revalidatePath(`/marketing/${campaignId}`);
  return { success: true };
}
