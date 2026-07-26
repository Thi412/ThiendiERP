import { getAutomationRules, getEmailOutbox } from "@/features/automation/queries";
import { RulesSection } from "@/components/automation/rules-section";
import { EmailOutboxSection } from "@/components/automation/email-outbox-section";

/**
 * Automation Center — Milestone 15, the final milestone in this phase's
 * roadmap. Task/Reminder automation are real, working features (both
 * create real Activities via the existing engine). Email automation
 * stops at a real, honest point — see EmailOutboxSection's own comment.
 */
export default async function AutomationPage() {
  const [rules, emailOutbox] = await Promise.all([getAutomationRules(), getEmailOutbox()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-h1">Automation Center</h1>
        <p className="mt-1 text-body text-neutral-700">
          Event-triggered automation: when a Lead is created, an Opportunity changes stage, or a Student
          enrolls, automatically create a follow-up Task or Reminder — or queue an email for later delivery.
        </p>
      </div>

      <RulesSection rules={rules} />
      <EmailOutboxSection entries={emailOutbox} />
    </div>
  );
}
