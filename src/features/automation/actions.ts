"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCurrentUserContext } from "@/lib/auth/current-user-context";
import type { AutomationActionType, AutomationRuleStatus } from "./types";

export interface AutomationActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

function freshCorrelationId(): string | null {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : null;
}

export async function createAutomationRule(input: {
  name: string;
  triggerEvent: string;
  actionType: AutomationActionType;
  subject?: string;
  dueInDays?: number;
  emailBody?: string;
}): Promise<AutomationActionResult> {
  const context = await requireCurrentUserContext();
  if (!context.branchId) {
    return { success: false, error: "Your account has no assigned branch yet — ask an admin to assign one." };
  }

  const actionConfig =
    input.actionType === "send_email"
      ? { subject: input.subject, body: input.emailBody }
      : { subject: input.subject, due_in_days: input.dueInDays ?? 1 };

  const supabase = await createClient();
  const { data, error } = await supabase.schema("automation").rpc("create_rule", {
    p_name: input.name,
    p_trigger_event: input.triggerEvent,
    p_action_type: input.actionType,
    p_action_config: actionConfig,
    p_company_id: context.companyId,
    p_branch_id: context.branchId,
    p_correlation_id: freshCorrelationId(),
  });

  if (error || !data) {
    return { success: false, error: error?.message ?? "Could not create this Automation Rule." };
  }

  revalidatePath("/automation");
  return { success: true, id: data };
}

export async function toggleAutomationRule(
  ruleId: string,
  newStatus: AutomationRuleStatus,
): Promise<AutomationActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("automation").rpc("toggle_rule", {
    p_rule_id: ruleId,
    p_new_status: newStatus,
    p_correlation_id: freshCorrelationId(),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/automation");
  return { success: true };
}
