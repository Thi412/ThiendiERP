import { createClient } from "@/lib/supabase/server";
import type { Lead, Opportunity } from "./types";

/**
 * Read paths — Server Components call these directly (CODING_STANDARDS.md's
 * "data-fetching in Server Components, not client-side effects" rule).
 * Every query runs under the caller's own session (lib/supabase/server.ts),
 * so RLS (migration 013) does the actual access-control work; these
 * functions never need to re-check "is this user allowed to see this
 * Lead" themselves.
 */

function toLead(row: {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  source: Lead["source"];
  status: Lead["status"];
  closed_lost_reason: string | null;
  assigned_to: string | null;
  notes: string | null;
  tags: string[];
  next_follow_up_at: string | null;
  created_at: string;
}): Lead {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    source: row.source,
    status: row.status,
    closedLostReason: row.closed_lost_reason,
    assignedTo: row.assigned_to,
    notes: row.notes,
    tags: row.tags ?? [],
    nextFollowUpAt: row.next_follow_up_at,
    createdAt: row.created_at,
  };
}

function toOpportunity(row: {
  id: string;
  lead_id: string | null;
  name: string;
  status: Opportunity["status"];
  estimated_value: number | null;
  currency: string;
  probability: number;
  assigned_to: string | null;
  expected_close_date: string | null;
  notes: string | null;
  created_at: string;
}): Opportunity {
  return {
    id: row.id,
    leadId: row.lead_id,
    name: row.name,
    status: row.status,
    estimatedValue: row.estimated_value,
    currency: row.currency,
    probability: row.probability,
    assignedTo: row.assigned_to,
    expectedCloseDate: row.expected_close_date,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export interface LeadListFilters {
  search?: string;
  status?: Lead["status"];
  source?: Lead["source"];
  sortBy?: "created_at" | "full_name" | "status";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface LeadListResult {
  leads: Lead[];
  totalCount: number;
}

/**
 * Lead List — CRM Core phase, Milestone 2. Search/filter/sort/pagination
 * all happen server-side (URL searchParams drive this, see the page
 * component) — RLS still governs the underlying visibility exactly like
 * every other CRM read; a filter only narrows WITHIN what the caller can
 * already see, never expands it.
 */
export async function getLeads(filters: LeadListFilters = {}): Promise<LeadListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("crm")
    .from("leads")
    .select(
      "id, full_name, phone, email, source, status, closed_lost_reason, assigned_to, notes, tags, next_follow_up_at, created_at",
      { count: "exact" },
    );

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`);
    }
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  if (filters.source) {
    query = query.eq("source", filters.source);
  }

  query = query
    .order(filters.sortBy ?? "created_at", { ascending: filters.sortDir === "asc" })
    .range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Leads: ${error.message}`);
  }

  return { leads: (data ?? []).map(toLead), totalCount: count ?? 0 };
}

export async function getLead(id: string): Promise<Lead | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("crm")
    .from("leads")
    .select(
      "id, full_name, phone, email, source, status, closed_lost_reason, assigned_to, notes, tags, next_follow_up_at, created_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Lead ${id}: ${error.message}`);
  }

  return data ? toLead(data) : null;
}

/** The Opportunity created for a given Lead, if it has been qualified. */
export async function getOpportunityForLead(leadId: string): Promise<Opportunity | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("crm")
    .from("opportunities")
    .select("id, lead_id, name, status, estimated_value, currency, probability, assigned_to, expected_close_date, notes, created_at")
    .eq("lead_id", leadId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Opportunity for Lead ${leadId}: ${error.message}`);
  }

  return data ? toOpportunity(data) : null;
}

export async function getOpportunity(id: string): Promise<Opportunity | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("crm")
    .from("opportunities")
    .select("id, lead_id, name, status, estimated_value, currency, probability, assigned_to, expected_close_date, notes, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Opportunity ${id}: ${error.message}`);
  }

  return data ? toOpportunity(data) : null;
}

/** Every Opportunity visible to the caller (RLS decides which) — the Pipeline Board's data source (SRS-011, amended). */
export async function getOpportunities(): Promise<Opportunity[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("crm")
    .from("opportunities")
    .select("id, lead_id, name, status, estimated_value, currency, probability, assigned_to, expected_close_date, notes, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load Opportunities: ${error.message}`);
  }

  return (data ?? []).map(toOpportunity);
}

export interface AssignableUser {
  id: string;
  fullName: string | null;
  email: string;
}

/** Every user in the caller's own company who could be a reassignment target — scoped by RLS on core.users exactly like Settings' own Branch/Roles screens. */
export async function getAssignableUsers(): Promise<AssignableUser[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.from("users").select("id, full_name, email").order("email");

  if (error) {
    throw new Error(`Failed to load users: ${error.message}`);
  }

  return (data ?? []).map((u) => ({ id: u.id, fullName: u.full_name, email: u.email }));
}

export interface LeadActivityEvent {
  id: string;
  eventName: string;
  payload: Record<string, unknown>;
  actorId: string | null;
  createdAt: string;
}

/**
 * A Lead's activity history — CRM Core phase, Milestone 2. Deliberately
 * NOT the full event-sourced Opportunity Timeline (a later, paused
 * milestone per CRM_IMPLEMENTATION_PLAN.md) — this is a narrower,
 * self-contained read of `core.domain_events` filtered to one Lead's own
 * aggregate_id, made possible by migration 00000000000057's SELECT
 * policy fix. Relies on that same policy — if it is ever reverted, this
 * query (and the sequence-number computation every event publisher
 * depends on) both break identically.
 */
export async function getLeadActivityHistory(leadId: string): Promise<LeadActivityEvent[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("domain_events")
    .select("id, event_name, payload, actor_id, created_at")
    .eq("aggregate_id", leadId)
    .order("sequence_number", { ascending: false });

  if (error) {
    throw new Error(`Failed to load activity history: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    eventName: row.event_name,
    payload: row.payload as Record<string, unknown>,
    actorId: row.actor_id,
    createdAt: row.created_at,
  }));
}

export interface OpportunityListFilters {
  search?: string;
  status?: Opportunity["status"];
  sortBy?: "created_at" | "name" | "status" | "estimated_value";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface OpportunityListResult {
  opportunities: Opportunity[];
  totalCount: number;
}

/**
 * Opportunity List — CRM Core phase, Milestone 3. Deliberately a SEPARATE
 * function from getOpportunities() (which /crm/pipeline already relies on
 * for its own, unfiltered, all-visible-Opportunities read) — adding
 * search/filter/sort/pagination here follows the exact pattern
 * getLeads()/LeadListFilters already established in Milestone 2, without
 * touching the Pipeline Board's existing data source at all.
 */
export async function getOpportunitiesList(filters: OpportunityListFilters = {}): Promise<OpportunityListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("crm")
    .from("opportunities")
    .select(
      "id, lead_id, name, status, estimated_value, currency, probability, assigned_to, expected_close_date, notes, created_at",
      { count: "exact" },
    );

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.ilike("name", `%${term}%`);
    }
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  query = query.order(filters.sortBy ?? "created_at", { ascending: filters.sortDir === "asc" }).range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Opportunities: ${error.message}`);
  }

  return { opportunities: (data ?? []).map(toOpportunity), totalCount: count ?? 0 };
}

export interface OpportunityStageEvent {
  id: string;
  eventName: string;
  payload: Record<string, unknown>;
  actorId: string | null;
  createdAt: string;
}

/**
 * Stage history — CRM Core phase, Milestone 3. Same shape as
 * getLeadActivityHistory() (Milestone 2): a narrow, single-aggregate read
 * of core.domain_events, not the full Opportunity Timeline projection
 * (still a later, paused milestone). Relies on the same SELECT policy
 * fix (migration 00000000000057) Milestone 2 already required and
 * verified — no Event Infrastructure change needed for this milestone.
 */
export async function getOpportunityStageHistory(opportunityId: string): Promise<OpportunityStageEvent[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("domain_events")
    .select("id, event_name, payload, actor_id, created_at")
    .eq("aggregate_id", opportunityId)
    .order("sequence_number", { ascending: false });

  if (error) {
    throw new Error(`Failed to load stage history: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    eventName: row.event_name,
    payload: row.payload as Record<string, unknown>,
    actorId: row.actor_id,
    createdAt: row.created_at,
  }));
}
