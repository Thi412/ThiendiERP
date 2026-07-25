import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges Tailwind classes safely (later classes win over earlier
 * conflicting ones) — the standard shadcn/ui utility. Every component in
 * components/ui uses this instead of string concatenation, so consumers
 * can override a component's default classes via a `className` prop
 * without fighting specificity.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
