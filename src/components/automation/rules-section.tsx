"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AutomationRule, AutomationActionType } from "@/features/automation/types";
import { ACTION_TYPE_LABEL, TRIGGER_EVENT_OPTIONS } from "@/features/automation/types";
import { createAutomationRule, toggleAutomationRule } from "@/features/automation/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const ACTION_TYPES: AutomationActionType[] = ["create_task", "create_reminder", "send_email"];

export function CreateRuleForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [triggerEvent, setTriggerEvent] = useState<string>(TRIGGER_EVENT_OPTIONS[0]);
  const [actionType, setActionType] = useState<AutomationActionType>("create_task");
  const [subject, setSubject] = useState("");
  const [dueInDays, setDueInDays] = useState("1");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !subject.trim()) return;

    startTransition(async () => {
      const result = await createAutomationRule({
        name,
        triggerEvent,
        actionType,
        subject,
        dueInDays: Number(dueInDays) || 1,
      });
      if (result.success) {
        toast({ title: "Rule created", variant: "success" });
        setName("");
        setSubject("");
        setOpen(false);
        router.refresh();
      } else {
        toast({ title: "Could not create Rule", description: result.error, variant: "danger" });
      }
    });
  }

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        New Rule
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-md border border-border p-4">
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Trigger event</label>
        <select
          value={triggerEvent}
          onChange={(e) => setTriggerEvent(e.target.value)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {TRIGGER_EVENT_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Action</label>
        <select
          value={actionType}
          onChange={(e) => setActionType(e.target.value as AutomationActionType)}
          className="h-9 rounded-md border border-border bg-background px-3 text-small outline-none focus:ring-2 focus:ring-primary"
        >
          {ACTION_TYPES.map((a) => (
            <option key={a} value={a}>
              {ACTION_TYPE_LABEL[a]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-caption text-neutral-500">Subject</label>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-48" />
      </div>
      {actionType !== "send_email" && (
        <div className="flex flex-col gap-1">
          <label className="text-caption text-neutral-500">Due in (days)</label>
          <Input
            type="number"
            min="0"
            value={dueInDays}
            onChange={(e) => setDueInDays(e.target.value)}
            className="w-20"
          />
        </div>
      )}
      <Button type="submit" size="sm" disabled={isPending || !name.trim() || !subject.trim()}>
        {isPending ? "Creating..." : "Create"}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}

export function RuleRow({ rule }: { rule: AutomationRule }) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function toggle() {
    startTransition(async () => {
      const result = await toggleAutomationRule(rule.id, rule.status === "active" ? "inactive" : "active");
      if (result.success) {
        toast({ title: "Rule updated", variant: "success" });
        router.refresh();
      } else {
        toast({ title: "Could not update Rule", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <div className="flex items-center justify-between border-b border-border py-3 last:border-b-0">
      <div>
        <p className="font-medium">{rule.name}</p>
        <p className="text-caption text-neutral-500">
          On <span className="font-mono">{rule.triggerEvent}</span> -&gt; {ACTION_TYPE_LABEL[rule.actionType]}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={rule.status === "active" ? "success" : "neutral"}>{rule.status}</Badge>
        <Button size="sm" variant="outline" disabled={isPending} onClick={toggle}>
          {rule.status === "active" ? "Deactivate" : "Activate"}
        </Button>
      </div>
    </div>
  );
}

export function RulesSection({ rules, canManage }: { rules: AutomationRule[]; canManage: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Automation Rules</CardTitle>
        {canManage && <CreateRuleForm />}
      </CardHeader>
      <CardContent>
        {rules.length === 0 ? (
          <p className="text-small text-neutral-500">No Automation Rules yet.</p>
        ) : (
          <div>
            {rules.map((r) => (
              <RuleRow key={r.id} rule={r} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
