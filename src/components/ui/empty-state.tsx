import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * EmptyState — SRS-006 §15: "Không bao giờ để trắng" (never leave a screen
 * blank). Every future module's list screen (Lead List, Student List, etc.)
 * uses this for its zero-data state, always paired with an action per
 * SRS-008 §14's pattern ("No Leads Yet" / "Create your first lead").
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-10 text-center",
      )}
    >
      <p className="text-h4 font-medium">{title}</p>
      {description && <p className="max-w-sm text-small text-neutral-500">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
