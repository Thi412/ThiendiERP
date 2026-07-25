import { z } from "zod";

/** Validation for the "assign role/branch" admin form. */
export const AssignUserRoleSchema = z.object({
  userId: z.string().uuid("Invalid user."),
  roleId: z.string().uuid("Select a role."),
  branchId: z.string().uuid("Select a branch."),
});

export type AssignUserRoleInput = z.infer<typeof AssignUserRoleSchema>;
