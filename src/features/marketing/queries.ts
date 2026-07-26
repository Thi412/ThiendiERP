import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "./types";

function toCampaign(row: {
  id: string;
  name: string;
  channel: Campaign["channel"];
  utm_campaign: string | null;
  status: Campaign["status"];
  budget: number | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_at: string;
}): Campaign {
  return {
    id: row.id,
    name: row.name,
    channel: row.channel,
    utmCampaign: row.utm_campaign,
    status: row.status,
    budget: row.budget,
    startDate: row.start_date,
    endDate: row.end_date,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

const CAMPAIGN_COLUMNS = "id, name, channel, utm_campaign, status, budget, start_date, end_date, notes, created_at";

export async function getCampaigns(): Promise<Campaign[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketing")
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Campaigns: ${error.message}`);
  return (data ?? []).map(toCampaign);
}

export async function getCampaign(campaignId: string): Promise<Campaign | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketing")
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .eq("id", campaignId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load Campaign: ${error.message}`);
  return data ? toCampaign(data) : null;
}

export interface CampaignLeadAttribution {
  leadId: string;
  fullName: string;
  status: string;
  utmSource: string | null;
  utmMedium: string | null;
  createdAt: string;
}

/** Lead Attribution — every Lead attributed to this Campaign via campaign_id (migration 076). No join to a separate attribution table; crm.leads carries this directly. */
export async function getLeadsForCampaign(campaignId: string): Promise<CampaignLeadAttribution[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("crm")
    .from("leads")
    .select("id, full_name, status, utm_source, utm_medium, created_at")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load attributed Leads: ${error.message}`);

  return (data ?? []).map((row) => ({
    leadId: row.id,
    fullName: row.full_name,
    status: row.status,
    utmSource: row.utm_source,
    utmMedium: row.utm_medium,
    createdAt: row.created_at,
  }));
}
