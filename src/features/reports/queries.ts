import { createClient } from "@/lib/supabase/server";

/**
 * Reporting & BI (Milestone 14). Deliberately read-only, same design
 * principle as the original Business Dashboard (Milestone 1): no new
 * tables, no new permissions, no new Postgres functions. Every query
 * here aggregates over tables that already exist, scoped by the exact
 * same RLS policies every other read in this app already goes through —
 * a Sales Consultant sees only their own scope, a manager with
 * manage_team/cross_branch_visible sees more, identically to `/crm`,
 * `/crm/pipeline`, and the Dashboard itself.
 */

export interface FunnelStage {
  stage: string;
  count: number;
}

/** Lead -> Opportunity -> Won funnel, in the natural progression order. */
export async function getFunnelMetrics(): Promise<FunnelStage[]> {
  const supabase = await createClient();

  const { data: leadCounts, error: leadError } = await supabase.schema("crm").from("leads").select("status");

  if (leadError) throw new Error(`Failed to load funnel: ${leadError.message}`);

  const { data: oppCounts, error: oppError } = await supabase.schema("crm").from("opportunities").select("status");

  if (oppError) throw new Error(`Failed to load funnel: ${oppError.message}`);

  const leadStatusCounts = (leadCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + 1;
    return acc;
  }, {});

  const oppStatusCounts = (oppCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.status] = (acc[row.status] ?? 0) + 1;
    return acc;
  }, {});

  const totalLeads = (leadCounts ?? []).length;
  const qualifiedLeads = leadStatusCounts.qualified ?? 0;
  const totalOpportunities = (oppCounts ?? []).length;
  const wonOpportunities = oppStatusCounts.won ?? 0;

  return [
    { stage: "Total Leads", count: totalLeads },
    { stage: "Qualified", count: qualifiedLeads },
    { stage: "Opportunities", count: totalOpportunities },
    { stage: "Won", count: wonOpportunities },
  ];
}

export interface ConsultantPerformance {
  userId: string;
  leadCount: number;
  opportunityCount: number;
  wonCount: number;
  totalRevenue: number;
}

/**
 * Per-consultant performance — grouped client-side after fetching
 * RLS-scoped rows (a manager sees their branch's consultants; a plain
 * consultant only ever sees their own row, since RLS never returns
 * anyone else's Leads/Opportunities to them in the first place).
 */
export async function getConsultantPerformance(): Promise<ConsultantPerformance[]> {
  const supabase = await createClient();

  const { data: leads, error: leadError } = await supabase.schema("crm").from("leads").select("assigned_to");

  if (leadError) throw new Error(`Failed to load performance: ${leadError.message}`);

  const { data: opportunities, error: oppError } = await supabase
    .schema("crm")
    .from("opportunities")
    .select("assigned_to, status, estimated_value");

  if (oppError) throw new Error(`Failed to load performance: ${oppError.message}`);

  const byUser = new Map<string, ConsultantPerformance>();

  function ensure(userId: string): ConsultantPerformance {
    let entry = byUser.get(userId);
    if (!entry) {
      entry = { userId, leadCount: 0, opportunityCount: 0, wonCount: 0, totalRevenue: 0 };
      byUser.set(userId, entry);
    }
    return entry;
  }

  for (const lead of leads ?? []) {
    if (!lead.assigned_to) continue;
    ensure(lead.assigned_to).leadCount += 1;
  }

  for (const opp of opportunities ?? []) {
    if (!opp.assigned_to) continue;
    const entry = ensure(opp.assigned_to);
    entry.opportunityCount += 1;
    if (opp.status === "won") {
      entry.wonCount += 1;
      entry.totalRevenue += opp.estimated_value ?? 0;
    }
  }

  return Array.from(byUser.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);
}

export interface StudentConversionMetrics {
  totalOpportunities: number;
  wonOpportunities: number;
  totalStudents: number;
  conversionRate: number;
}

/** Opportunity -> Student conversion — how many Won deals actually produced an enrolled Student (education-type Contracts only). */
export async function getStudentConversionMetrics(): Promise<StudentConversionMetrics> {
  const supabase = await createClient();

  const { data: opportunities, error: oppError } = await supabase.schema("crm").from("opportunities").select("id, status");

  if (oppError) throw new Error(`Failed to load conversion metrics: ${oppError.message}`);

  const { count: studentCount, error: studentError } = await supabase
    .schema("education")
    .from("students")
    .select("id", { count: "exact", head: true });

  if (studentError) throw new Error(`Failed to load conversion metrics: ${studentError.message}`);

  const totalOpportunities = (opportunities ?? []).length;
  const wonOpportunities = (opportunities ?? []).filter((o) => o.status === "won").length;
  const totalStudents = studentCount ?? 0;

  return {
    totalOpportunities,
    wonOpportunities,
    totalStudents,
    conversionRate: wonOpportunities > 0 ? (totalStudents / wonOpportunities) * 100 : 0,
  };
}
