"use client";

import { useFormState, useFormStatus } from "react-dom";
import { assignUserRole, type SettingsActionResult } from "@/features/settings/actions";
import type { BranchOption, RoleOption } from "@/features/settings/types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useEffect } from "react";

const initialState: SettingsActionResult | null = null;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving..." : "Save"}
    </Button>
  );
}

export function AssignRoleForm({
  userId,
  currentRoleId,
  currentBranchId,
  roles,
  branches,
}: {
  userId: string;
  currentRoleId: string | null;
  currentBranchId: string | null;
  roles: RoleOption[];
  branches: BranchOption[];
}) {
  const [state, formAction] = useFormState(assignUserRole, initialState);
  const { toast } = useToast();

  useEffect(() => {
    if (state?.success) {
      toast({ title: "Saved", description: "Role and branch updated.", variant: "success" });
    } else if (state?.error) {
      toast({ title: "Could not save", description: state.error, variant: "danger" });
    }
  }, [state, toast]);

  return (
    <form action={formAction} className="flex max-w-md flex-col gap-4">
      <input type="hidden" name="userId" value={userId} />

      <div className="flex flex-col gap-1">
        <label htmlFor="roleId" className="text-small font-medium">
          Role
        </label>
        <select
          id="roleId"
          name="roleId"
          required
          defaultValue={currentRoleId ?? ""}
          className="h-9 rounded-md border border-border bg-background px-3 text-body outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="" disabled>
            Select a role...
          </option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.displayName}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="branchId" className="text-small font-medium">
          Branch
        </label>
        <select
          id="branchId"
          name="branchId"
          required
          defaultValue={currentBranchId ?? ""}
          className="h-9 rounded-md border border-border bg-background px-3 text-body outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="" disabled>
            Select a branch...
          </option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </div>

      {state?.error && (
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}

      <SubmitButton />
    </form>
  );
}
