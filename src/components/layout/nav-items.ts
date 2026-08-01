import {
  LayoutDashboard,
  Users,
  Briefcase,
  KanbanSquare,
  GraduationCap,
  Plane,
  Megaphone,
  Wallet,
  Handshake,
  UserCog,
  FileText,
  Bot,
  BarChart3,
  Zap,
  Settings,
} from "lucide-react";

/**
 * The full module list per SRS-006 §6 — every module is listed here from
 * Phase 1 onward, even the ones with no functionality yet (they route to a
 * shared "Coming Soon" placeholder, per SRS-002 §4's "Dashboard/module
 * scaffolding exists before the module itself does" pattern). This is what
 * makes Phase 2+ feel like "turning a module on" rather than "adding
 * navigation" — the Phase 1 Implementation Plan's Workstream E goal.
 *
 * `requiredPermission` (RBAC navigation audit) — the sidebar (see
 * sidebar.tsx) filters this list against the caller's actual permission
 * set before rendering, so a role only ever sees links to modules it can
 * do something in. `undefined` means "always visible to any signed-in,
 * role-assigned user" — used only for modules with no real access
 * boundary of their own (Dashboard, HR — every employee has a legitimate
 * reason to be there for their own Leave, AI Center — placeholder,
 * Reports — read-only and already correctly scoped by each underlying
 * module's own RLS, Settings — that page does its own stricter check).
 */
export interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  /** Which Roadmap phase actually implements this module — shown as a hint on the placeholder page. */
  phase: string;
  /** Permission code gating this item's visibility in the sidebar — see the module comment above for which items intentionally have none. */
  requiredPermission?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, phase: "Phase 1 (this round)" },
  // CRM Core (Phase 2) — split from a single "CRM" entry into its three
  // real screens, per CRM_CORE_REVIEW.md's navigation finding: none of
  // Leads/Opportunities/Pipeline were reachable from the sidebar except
  // Leads itself, and Pipeline/Opportunities is one of this phase's own
  // headline capabilities. Order matches the natural Lead -> Opportunity
  // -> Pipeline reading of the funnel.
  { label: "Leads", href: "/crm", icon: Users, phase: "Phase 2", requiredPermission: "crm.lead.view" },
  { label: "Opportunities", href: "/crm/opportunities", icon: Briefcase, phase: "Phase 2", requiredPermission: "crm.opportunity.view" },
  { label: "Pipeline", href: "/crm/pipeline", icon: KanbanSquare, phase: "Phase 2", requiredPermission: "crm.opportunity.view" },
  { label: "Education", href: "/education", icon: GraduationCap, phase: "Student Management (List + Detail, status transitions, Checklist/Activities/Timeline integration) built — CRM Core Milestone 8; attendance/assessments/certificates/course catalog remain later phases", requiredPermission: "education.student.view" },
  { label: "Immigration", href: "/immigration", icon: Plane, phase: "Case Management (List + Detail, status transitions, Checklist/Activities/Timeline integration) built — CRM Core Milestone 9; document generation, embassy correspondence tracking, and appointment scheduling remain later phases", requiredPermission: "immigration.case.view" },
  { label: "Finance", href: "/finance", icon: Wallet, phase: "Invoice/Payment/Revenue Dashboard (List + Detail, record_payment/cancel_invoice, Activities/Timeline integration) built — CRM Core Milestone 10; expense tracking, payroll, and general ledger remain later phases", requiredPermission: "finance.invoice.view" },
  { label: "Partners", href: "/partners", icon: Handshake, phase: "Partner/University/Agreement management (List + Detail, commission rate, status lifecycle, Activities/Timeline integration) built — CRM Core Milestone 11", requiredPermission: "partners.partner.view" },
  { label: "HR", href: "/hr", icon: UserCog, phase: "Departments/Leave/Performance Reviews built — CRM Core Milestone 13 (Employee/Role reuse core.users/core.roles from Phase 1, not duplicated here); payroll and recruitment remain later phases" },
  { label: "AI Center", href: "/ai-center", icon: Bot, phase: "Phase 7" },
  { label: "Marketing", href: "/marketing", icon: Megaphone, phase: "Campaign Management + Lead Attribution (UTM source/medium/campaign on Lead, Activities/Timeline integration) built — CRM Core Milestone 12; email automation, ad platform sync, and audience segmentation remain later phases", requiredPermission: "marketing.campaign.view" },
  { label: "Reports", href: "/reports", icon: BarChart3, phase: "KPI Dashboard/Funnel/Revenue/Student Conversion/Consultant Performance built — CRM Core Milestone 14; entirely read-only, no new schema, reuses each module's own RLS-scoped data exactly like the Business Dashboard (Milestone 1)" },
  { label: "Documents", href: "/documents", icon: FileText, phase: "Documents Hub v1 (Search-first Browse default landing, Dashboard tab, Bulk Actions, virtualized table, Saved Views) built; OCR and AI Document search remain later phases", requiredPermission: "documents.checklist.view" },
  { label: "Automation", href: "/automation", icon: Zap, phase: "Event-triggered Task/Reminder automation built and working (creates real Activities); Email automation queues to an outbox honestly — no provider configured, wiring one is a remaining decision — CRM Core Milestone 15", requiredPermission: "automation.rule.view" },
  { label: "Settings", href: "/settings", icon: Settings, phase: "User/Role/Branch admin built (Workstream I, first slice); full SRS-024 scope is later phases", requiredPermission: "core.users.manage" },
];
