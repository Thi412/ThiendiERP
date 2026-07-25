import { createClient } from "@/lib/supabase/server";
import type { LeadStatus, OpportunityStatus } from "@/features/crm/types";

/**
 * Milestone 1 — Business Dashboard (CRM Core phase). Deliberately
 * read-only: no new tables, no new permissions, no new Postgres
 * functions. Every query here is a plain aggregation over tables that
 * already exist, scoped by the exact same RLS policies every other read
 * in this codebase already goes through (crm.lead.view/crm.opportunity.view/
 * crm.quotation.view/crm.contract.view) — a Sales Consultant sees only
 * their own scope, a manager with `manage_team` sees their branch, exactly
 * like `/crm`, `/crm/pipeline`, and every Opportunity/Lead read already
 * built in earlier rounds.
 */

export interface PipelineSummary {
  status: OpportunityStatus;
  count: number;
}

export interface LeadSummary {
  status: LeadStatus;
  count: number;
}

export interface QuotationAwaitingAction {
  id: string;
  opportunityId: string;
  opportunityName: string;
  version: number;
  totalAmount: number;
  currency: string;
  createdAt: string;
}

export interface RecentContract {
  id: string;
  opportunityId: string;
  opportunityName: string;
  contractNumber: string | null;
  totalValue: number;
  currency: string;
  signedAt: string | null;
}

export interface DashboardData {
  pipelineSummary: PipelineSummary[];
  leadSummary: LeadSummary[];
  openLeadsTotal: number;
  quotationsAwaitingAction: QuotationAwaitingAction[];
  recentContracts: RecentContract[];
}

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await createClient();

  const [leadsResult, opportunitiesResult, quotationsResult, contractsResult] = await Promise.all([
    supabase.schema("crm").from("leads").select("status"),
    supabase.schema("crm").from("opportunities").select("status"),
    supabase
      .schema("crm")
      .from("quotations")
      .select("id, opportunity_id, version, total_amount, currency, created_at")
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .schema("crm")
      .from("contracts")
      .select("id, opportunity_id, contract_number, total_value, currency, signed_at")
      .eq("status", "signed")
      .order("signed_at", { ascending: false })
      .limit(5),
  ]);

  if (leadsResult.error) throw new Error(`Failed to load Lead summary: ${leadsResult.error.message}`);
  if (opportunitiesResult.error)
    throw new Error(`Failed to load Pipeline summary: ${opportunitiesResult.error.message}`);
  if (quotationsResult.error)
    throw new Error(`Failed to load Quotations awaiting action: ${quotationsResult.error.message}`);
  if (contractsResult.error) throw new Error(`Failed to load recent Contracts: ${contractsResult.error.message}`);

  const leadCounts = new Map<LeadStatus, number>();
  for (const row of leadsResult.data ?? []) {
    leadCounts.set(row.status, (leadCounts.get(row.status) ?? 0) + 1);
  }

  const opportunityCounts = new Map<OpportunityStatus, number>();
  for (const row of opportunitiesResult.data ?? []) {
    opportunityCounts.set(row.status, (opportunityCounts.get(row.status) ?? 0) + 1);
  }

  const openLeadStatuses: LeadStatus[] = ["new", "contacted", "consultation"];
  const openLeadsTotal = openLeadStatuses.reduce((sum, status) => sum + (leadCounts.get(status) ?? 0), 0);

  const opportunityIds = [
    ...(quotationsResult.data ?? []).map((q) => q.opportunity_id),
    ...(contractsResult.data ?? []).map((c) => c.opportunity_id),
  ];

  const { data: opportunityNames } =
    opportunityIds.length > 0
      ? await supabase.schema("crm").from("opportunities").select("id, name").in("id", opportunityIds)
      : { data: [] as { id: string; name: string }[] };

  const nameById = new Map((opportunityNames ?? []).map((o) => [o.id, o.name]));

  return {
    pipelineSummary: Array.from(opportunityCounts.entries()).map(([status, count]) => ({ status, count })),
    leadSummary: Array.from(leadCounts.entries()).map(([status, count]) => ({ status, count })),
    openLeadsTotal,
    quotationsAwaitingAction: (quotationsResult.data ?? []).map((q) => ({
      id: q.id,
      opportunityId: q.opportunity_id,
      opportunityName: nameById.get(q.opportunity_id) ?? "—",
      version: q.version,
      totalAmount: q.total_amount,
      currency: q.currency,
      createdAt: q.created_at,
    })),
    recentContracts: (contractsResult.data ?? []).map((c) => ({
      id: c.id,
      opportunityId: c.opportunity_id,
      opportunityName: nameById.get(c.opportunity_id) ?? "—",
      contractNumber: c.contract_number,
      totalValue: c.total_value,
      currency: c.currency,
      signedAt: c.signed_at,
    })),
  };
}
