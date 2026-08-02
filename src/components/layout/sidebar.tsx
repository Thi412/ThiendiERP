"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import type { NavItem } from "./nav-items";
import { cn } from "@/lib/utils";

/**
 * Sidebar — SRS-006 §5 (280px, always present), §6 (module list), §12 (no
 * deep nesting — one click per module). Collapse state is local component
 * state for Phase 1; persisting it across sessions (a cookie or
 * core.settings-backed preference) is a small future improvement, not a
 * blocker for anything downstream.
 *
 * `items` (RBAC navigation audit) — passed down from AppShell, already
 * filtered server-side against the caller's real permissions. This
 * component never imports NAV_ITEMS directly, so it can't accidentally
 * render an unfiltered menu again.
 */
export function Sidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  // "Longest matching href wins" — needed now that nav items can nest
  // (e.g. "Leads" -> /crm and "Opportunities" -> /crm/opportunities both
  // match a pathname like /crm/opportunities/abc123 under a naive
  // startsWith check; picking the most specific match resolves the
  // ambiguity generically, without special-casing any one section).
  const activeHref = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <aside
      className={cn(
        "flex flex-col border-r border-border bg-neutral-50 transition-all duration-150",
        collapsed ? "w-16" : "w-[280px]",
      )}
    >
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {items.map((item) => {
          const active = item.href === activeHref;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-small font-medium transition-colors duration-150",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-neutral-700 hover:bg-neutral-100",
              )}
            >
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center justify-center gap-2 border-t border-border p-3 text-small text-neutral-500 hover:bg-neutral-100"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        {!collapsed && <span>Collapse</span>}
      </button>
    </aside>
  );
}
