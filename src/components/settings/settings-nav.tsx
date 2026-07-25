"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/settings", label: "Users" },
  { href: "/settings/branches", label: "Branches" },
  { href: "/settings/roles", label: "Roles & Permissions" },
  { href: "/settings/ai-routing", label: "AI Routing" },
  { href: "/settings/event-bus", label: "Event Bus" },
  { href: "/settings/checklist-templates", label: "Checklist Templates" },
];

/**
 * SRS-024's configuration domains (§3) each get their own screen rather
 * than one giant form — this nav is the only thing tying them together
 * visually. Users (the Workstream I slice) stays the default landing page
 * since it's the most frequently needed of the five.
 */
export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 border-b border-border pb-2">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-small font-medium",
              active ? "bg-primary/10 text-primary" : "text-neutral-700 hover:bg-neutral-100",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
