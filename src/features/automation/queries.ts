import { createClient } from "@/lib/supabase/server";
import type { AutomationRule, ExecutionLogEntry, EmailOutboxEntry } from "./types";

function toRule(row: {
  id: string;
  name: string;
  trigger_event: string;
  action_type: AutomationRule["actionType"];
  action_config: unknown;
  status: AutomationRule["status"];
  created_at: string;
}): AutomationRule {
  return {
    id: row.id,
    name: row.name,
    triggerEvent: row.trigger_event,
    actionType: row.action_type,
    actionConfig: (row.action_config as Record<string, unknown>) ?? {},
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function getAutomationRules(): Promise<AutomationRule[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("automation")
    .from("rules")
    .select("id, name, trigger_event, action_type, action_config, status, created_at")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load Automation Rules: ${error.message}`);
  return (data ?? []).map(toRule);
}

export async function getExecutionLogForRule(ruleId: string): Promise<ExecutionLogEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("automation")
    .from("execution_log")
    .select("id, rule_id, status, details, created_at")
    .eq("rule_id", ruleId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw new Error(`Failed to load execution log: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    ruleId: row.rule_id,
    status: row.status,
    details: row.details,
    createdAt: row.created_at,
  }));
}

export async function getEmailOutbox(): Promise<EmailOutboxEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("automation")
    .from("email_outbox")
    .select("id, recipient, subject, body, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`Failed to load email outbox: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
  }));
}
