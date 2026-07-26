/**
 * Automation Center (Milestone 15). Task automation and Reminder
 * automation are real, working features — both create real
 * activities.activities rows via the existing Activities Engine. Email
 * automation stops at a real, honest point: no email provider is
 * configured anywhere in this codebase, so `send_email` rules render and
 * queue to automation.email_outbox (status 'queued') and never claim to
 * have sent anything — wiring the outbox to a real provider is a
 * business/infrastructure decision for a human to make.
 */

export type AutomationActionType = "create_task" | "create_reminder" | "send_email";
export type AutomationRuleStatus = "active" | "inactive";

export interface AutomationRule {
  id: string;
  name: string;
  triggerEvent: string;
  actionType: AutomationActionType;
  actionConfig: Record<string, unknown>;
  status: AutomationRuleStatus;
  createdAt: string;
}

export interface ExecutionLogEntry {
  id: string;
  ruleId: string;
  status: "success" | "failed" | "skipped";
  details: string | null;
  createdAt: string;
}

export interface EmailOutboxEntry {
  id: string;
  recipient: string | null;
  subject: string | null;
  body: string | null;
  status: "queued" | "sent" | "failed";
  createdAt: string;
}

export const ACTION_TYPE_LABEL: Record<AutomationActionType, string> = {
  create_task: "Create Task",
  create_reminder: "Create Reminder",
  send_email: "Send Email (queues to outbox — no provider configured)",
};

export const TRIGGER_EVENT_OPTIONS = [
  "LeadCreated",
  "OpportunityStageChanged",
  "OpportunityWon",
  "StudentEnrolled",
  "ImmigrationCaseOpened",
] as const;
