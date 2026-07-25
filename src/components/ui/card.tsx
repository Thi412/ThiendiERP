import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Card — SRS-006 §8: "Mọi card đều giống nhau... không dùng gradient,
 * animation, shadow quá lớn" (every card looks the same; no gradients,
 * animation, or heavy shadows). Deliberately plain by design, not by
 * oversight.
 */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-lg border border-border bg-background p-4", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mb-3 flex items-center justify-between", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-h4 font-semibold", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("text-body", className)} {...props} />;
}
