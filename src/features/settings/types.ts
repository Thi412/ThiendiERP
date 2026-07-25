/**
 * Settings (Workstream I, first slice: User/Role/Branch administration).
 * Full SRS-024 scope (AI Gateway routing config, Event Bus DLQ review,
 * per-module pipeline configuration, etc.) remains future work — this
 * slice covers exactly what the Phase 1 Implementation Plan's Workstream D
 * flagged as missing: a real UI for `core.assign_user_role()`, replacing
 * the SQL-editor-only path documented in the README until now.
 */

export interface AdminUser {
  id: string;
  fullName: string | null;
  email: string;
  status: "active" | "inactive" | "suspended";
  roleId: string | null;
  roleName: string | null;
  branchId: string | null;
  branchName: string | null;
}

export interface RoleOption {
  id: string;
  displayName: string;
}

export interface BranchOption {
  id: string;
  name: string;
}
