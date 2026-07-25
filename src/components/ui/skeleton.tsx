import { cn } from "@/lib/utils";

/**
 * Skeleton — SRS-006 §16: "Skeleton. Không Spinner." (Skeleton loading
 * states everywhere; no spinners). Every future module's table/detail page
 * loading state composes this rather than introducing a spinner.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-neutral-100", className)}
      {...props}
    />
  );
}
