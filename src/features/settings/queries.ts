import { createClient } from "@/lib/supabase/server";
import type { AdminUser, BranchOption, RoleOption } from "./types";

/**
 * Deliberately three separate queries joined in application code, rather
 * than a PostgREST embedded select (`users(...), roles(...)`) — our
 * hand-written src/types/database.ts placeholder doesn't model foreign-key
 * relationships the way `supabase gen types` output does, so embedded
 * selects wouldn't type-check reliably. Once a real project is linked and
 * types are regenerated, this can be simplified to a single embedded query.
 */
export async function getAdminUsers(): Promise<AdminUser[]> {
  const supabase = await createClient();

  const [{ data: users, error: usersError }, { data: roles, error: rolesError }, { data: branches, error: branchesError }] =
    await Promise.all([
      supabase.from("users").select("id, full_name, email, status, role_id, branch_id").order("email"),
      supabase.from("roles").select("id, display_name"),
      supabase.from("branches").select("id, name"),
    ]);

  if (usersError) throw new Error(`Failed to load users: ${usersError.message}`);
  if (rolesError) throw new Error(`Failed to load roles: ${rolesError.message}`);
  if (branchesError) throw new Error(`Failed to load branches: ${branchesError.message}`);

  const roleById = new Map((roles ?? []).map((r) => [r.id, r.display_name]));
  const branchById = new Map((branches ?? []).map((b) => [b.id, b.name]));

  return (users ?? []).map((u) => ({
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    status: u.status,
    roleId: u.role_id,
    roleName: u.role_id ? (roleById.get(u.role_id) ?? null) : null,
    branchId: u.branch_id,
    branchName: u.branch_id ? (branchById.get(u.branch_id) ?? null) : null,
  }));
}

export async function getAdminUser(id: string): Promise<AdminUser | null> {
  const users = await getAdminUsers();
  return users.find((u) => u.id === id) ?? null;
}

export async function getRoleOptions(): Promise<RoleOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("roles")
    .select("id, display_name")
    .order("display_name");

  if (error) throw new Error(`Failed to load roles: ${error.message}`);

  return (data ?? []).map((r) => ({ id: r.id, displayName: r.display_name }));
}

export async function getBranchOptions(): Promise<BranchOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.from("branches").select("id, name").order("name");

  if (error) throw new Error(`Failed to load branches: ${error.message}`);

  return (data ?? []).map((b) => ({ id: b.id, name: b.name }));
}
