import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Input — SRS-006 §10: label always above the field, real-time validation
 * surfaced by the consuming form (see components/auth/login-form.tsx for
 * the pattern), never placeholder-only labeling.
 */
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-9 w-full rounded-md border border-border bg-background px-3 text-body outline-none transition-colors duration-150 placeholder:text-neutral-500 focus:ring-2 focus:ring-primary disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
