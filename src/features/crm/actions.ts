"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import { CreateLeadSchema, MarkOpportunityLostSchema } from "./schemas";

export interface CrmActionResult {
  success: boolean;
  error?: string;
}

/**
 * Create a Lead — SRS-010 (amended). Assigned to the creating Sales
 * Consultant by default; reassigning to a teammate is `reassignLead()`
 * below (CRM Core phase, Milestone 2). Calls `crm.create_lead()`
 * (migration 056) rather than a raw table INSERT, so Lead creation and
 * publishing `LeadCreated` happen atomically — never a separate,
 * non-atomic event-publish call bolted on afterward.
 */
export async function createLead(
  _prevState: CrmActionResult | null,
  formData: FormData,
): Promise<CrmActionResult> {
  const parsed = CreateLeadSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    source: formData.get("source"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const context = await requireCurrentUserContext();

  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const supabase = await createClient();

  const { data: leadId, error } = await supabase.schema("crm").rpc("create_lead", {
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone || null,
    p_email: parsed.data.email || null,
    p_source: parsed.data.source,
    p_notes: parsed.data.notes || null,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
  });

  if (error || !leadId) {
    // Per API_GUIDELINES.md — surface a safe message, not the raw DB error
    // (which could otherwise leak schema/permission detail to the client).
    return { success: false, error: "Could not create this Lead. Check required fields and try again." };
  }

  revalidatePath("/crm");
  redirect(`/crm/${leadId}`);
}

/**
 * Reassign a Lead to a different Sales Consultant — CRM Core phase,
 * Milestone 2. Delegates entirely to `crm.reassign_lead()` (migration
 * 056), which checks `crm.lead.reassign` itself, writes an
 * `audit.audit_logs` entry, and publishes `LeadReassigned` with both
 * `correlation_id` and `actor_id` — this action's only job is passing a
 * fresh correlation_id through and translating a database error into a
 * safe message.
 */
export async function reassignLead(leadId: string, newAssignedTo: string): Promise<CrmActionResult> {
  const supabase = await createClient();
  const correlationId =
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;

  const { error } = await supabase.schema("crm").rpc("reassign_lead", {
    p_lead_id: leadId,
    p_new_assigned_to: newAssignedTo,
    p_correlation_id: correlationId ?? null,
  });

  if (error) {
    // crm.reassign_lead() (migration 056) raises deliberately
    // user-appropriate exception text, safe to surface as-is — same
    // reasoning as qualifyLead()/markOpportunityWon().
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/${leadId}`);
  return { success: true };
}

/**
 * Qualify a Lead — the one and only path to an Opportunity
 * (PROJECT_DOCUMENTATION.md §7.2). Delegates entirely to crm.qualify_lead()
 * (migration 014); this action's only job is calling it and translating a
 * database error into a safe, user-facing message.
 */
export async function qualifyLead(leadId: string): Promise<CrmActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.schema("crm").rpc("qualify_lead", { p_lead_id: leadId });

  if (error) {
    // Unlike createLead's generic fallback above, this message is safe to
    // show as-is: crm.qualify_lead() (migration 014) raises deliberately
    // user-appropriate exception text ("Lead X cannot be qualified from
    // status..."), not a raw Postgres constraint error.
    return { success: false, error: error.message };
  }

  revalidatePath(`/crm/${leadId}`);
  revalidatePath("/crm");
  return { success: true };
}

/**
 * Pipeline Board actions — SRS-011 (amended). Each delegates entirely to
 * its matching Postgres function (migration 038), which checks
 * crm.opportunity.update itself (migration 037) — no separate check
 * needed here, same pattern as every other CRM action in this file.
 */

export async function updateOpportunityStage(
  opportunityId: string,
  newStatus: "open" | "proposal" | "negotiation" | "verbal_agreement",
): Promise<CrmActionResult> {
  const supabase = await createClient();
  const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;

  const { error } = await supabase.schema("crm").rpc("update_opportunity_stage", {
    p_opportunity_id: opportunityId,
    p_new_status: newStatus,
    p_correlation_id: correlationId ?? null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/crm/pipeline");
  revalidatePath("/crm/opportunities");
  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function markOpportunityWon(opportunityId: string): Promise<CrmActionResult> {
  const supabase = await createClient();
  const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;
  const { error } = await supabase
    .schema("crm")
    .rpc("mark_opportunity_won", { p_opportunity_id: opportunityId, p_correlation_id: correlationId ?? null });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/crm/pipeline");
  revalidatePath("/crm/opportunities");
  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

export async function markOpportunityLost(opportunityId: string, reason: string): Promise<CrmActionResult> {
  const parsed = MarkOpportunityLostSchema.safeParse({ opportunityId, reason });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const supabase = await createClient();
  const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;
  const { error } = await supabase.schema("crm").rpc("mark_opportunity_lost", {
    p_opportunity_id: opportunityId,
    p_reason: reason,
    p_correlation_id: correlationId ?? null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/crm/pipeline");
  revalidatePath("/crm/opportunities");
  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

/**
 * Update a Lead's Tags and/or Next Follow-up date — CRM Core phase,
 * Milestone 2. Plain table UPDATE, already covered by the existing
 * `leads_update` RLS policy (migration 013) — no new function needed,
 * unlike `reassign_lead()`, since this doesn't need its own audit-log/
 * event-publish side effects (a note-taking-style edit, not a meaningful
 * business state transition).
 */
export async function updateLeadMeta(
  leadId: string,
  fields: { tags?: string[]; nextFollowUpAt?: string | null },
): Promise<CrmActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("crm")
    .from("leads")
    .update({
      ...(fields.tags !== undefined ? { tags: fields.tags } : {}),
      ...(fields.nextFollowUpAt !== undefined ? { next_follow_up_at: fields.nextFollowUpAt } : {}),
    })
    .eq("id", leadId);

  if (error) {
    return { success: false, error: "Could not update this Lead. You may not have permission." };
  }

  revalidatePath(`/crm/${leadId}`);
  return { success: true };
}

/**
 * Reassign an Opportunity — CRM Core phase, Milestone 3. Mirrors
 * reassignLead() (Milestone 2) exactly. Delegates entirely to
 * crm.reassign_opportunity() (migration 058), which checks
 * crm.opportunity.reassign itself, writes an audit.audit_logs entry, and
 * publishes OpportunityReassigned with both correlation_id and actor_id.
 */
export async function reassignOpportunity(opportunityId: string, newAssignedTo: string): Promise<CrmActionResult> {
  const supabase = await createClient();
  const correlationId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined;

  const { error } = await supabase.schema("crm").rpc("reassign_opportunity", {
    p_opportunity_id: opportunityId,
    p_new_assigned_to: newAssignedTo,
    p_correlation_id: correlationId ?? null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/crm/opportunities");
  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}

/**
 * Update an Opportunity's Notes and/or Expected Close Date — CRM Core
 * phase, Milestone 3. Plain table UPDATE, already covered by the existing
 * `opportunities_update` RLS policy — same reasoning as updateLeadMeta()
 * (Milestone 2): a note-taking-style edit, not a meaningful business
 * state transition, so no new function/audit/event needed.
 */
export async function updateOpportunityMeta(
  opportunityId: string,
  fields: { notes?: string; expectedCloseDate?: string | null },
): Promise<CrmActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .schema("crm")
    .from("opportunities")
    .update({
      ...(fields.notes !== undefined ? { notes: fields.notes } : {}),
      ...(fields.expectedCloseDate !== undefined ? { expected_close_date: fields.expectedCloseDate } : {}),
    })
    .eq("id", opportunityId);

  if (error) {
    return { success: false, error: "Could not update this Opportunity. You may not have permission." };
  }

  revalidatePath(`/crm/opportunities/${opportunityId}`);
  return { success: true };
}
