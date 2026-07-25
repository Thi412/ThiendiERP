import type { LucideIcon } from "lucide-react";
import {
  UserPlus,
  UserCheck,
  ArrowRightLeft,
  ArrowRight,
  Trophy,
  XCircle,
  CheckCircle2,
  Ban,
  FileCheck,
  ClipboardCheck,
  ShieldCheck,
  Circle,
} from "lucide-react";

export interface TimelineEventRenderer {
  icon: LucideIcon;
  title: (payload: Record<string, unknown>) => string;
  description?: (payload: Record<string, unknown>) => string | null;
}

/**
 * Event registry — docs/timeline-engine/TIMELINE_ARCHITECTURE.md section 8.
 * Purely a display concern: NOT a projection, NOT required for an event
 * to appear on the Timeline (see humanizeEventName() below and
 * DEFAULT_RENDERER) — only for it to render with a custom icon/title
 * instead of the generic fallback. A future module registering its own
 * events here is the ONLY Timeline-owned code it ever touches, and it's
 * purely additive.
 */
const EVENT_REGISTRY: Record<string, TimelineEventRenderer> = {
  LeadCreated: { icon: UserPlus, title: () => "Lead created" },
  LeadQualified: { icon: UserCheck, title: () => "Qualified into an Opportunity" },
  LeadReassigned: { icon: ArrowRightLeft, title: () => "Reassigned" },
  OpportunityCreated: { icon: UserPlus, title: () => "Opportunity created" },
  OpportunityStageChanged: {
    icon: ArrowRight,
    title: (p) => `Stage changed: ${String(p.previous_status ?? "?")} -> ${String(p.new_status ?? "?")}`,
  },
  OpportunityWon: { icon: Trophy, title: () => "Marked Won" },
  OpportunityLost: {
    icon: XCircle,
    title: () => "Marked Lost",
    description: (p) => (p.reason ? `Reason: ${String(p.reason)}` : null),
  },
  OpportunityReassigned: { icon: ArrowRightLeft, title: () => "Reassigned" },
  ActivityCreated: { icon: ClipboardCheck, title: (p) => `Activity created: ${String(p.subject ?? "")}` },
  ActivityCompleted: { icon: CheckCircle2, title: () => "Activity completed" },
  ActivityCancelled: {
    icon: Ban,
    title: () => "Activity cancelled",
    description: (p) => (p.reason ? `Reason: ${String(p.reason)}` : null),
  },
  ActivityReassigned: { icon: ArrowRightLeft, title: () => "Activity reassigned" },
  ChecklistCompleted: { icon: FileCheck, title: () => "Document checklist completed" },
  ContractSigned: { icon: ShieldCheck, title: () => "Contract signed" },
};

/**
 * Handles both naming conventions already found in this codebase's real
 * event data (docs/timeline-engine/TIMELINE_ARCHITECTURE.md section 8):
 * PascalCase ("OpportunityStageChanged") and dotted.lowercase
 * ("core.role_assigned") both produce readable "Title Case" output.
 */
export function humanizeEventName(eventName: string): string {
  const withoutModulePrefix = eventName.includes(".") ? eventName.split(".").pop()! : eventName;
  const spaced = withoutModulePrefix.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return spaced
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function getRenderer(eventName: string): TimelineEventRenderer {
  const registered = EVENT_REGISTRY[eventName];
  if (registered) return registered;

  return {
    icon: Circle,
    title: () => humanizeEventName(eventName),
  };
}
