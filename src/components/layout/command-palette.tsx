"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import type { NavItem } from "./nav-items";
import { signOut } from "@/lib/auth/actions";

/**
 * Command Palette — SRS-006 §21 (Ctrl+K), §22 (keyboard shortcuts). Phase 1
 * seeds it with navigation + sign-out; each future module adds its own
 * "Create X" / "Search X" entries here as it's built (SRS-006 §21's
 * examples: "Create Student", "Create Lead", "Create Invoice") rather than
 * introducing a second command surface.
 *
 * Open state is lifted to AppShell so both the keyboard shortcut here AND
 * the Header's search box (SRS-006 §7: Search -> Command Palette) can
 * trigger the same single instance.
 *
 * `navItems` (RBAC navigation audit) — same already-permission-filtered
 * list AppShell passes to Sidebar, not the raw NAV_ITEMS constant. Ctrl+K
 * was letting a role jump straight to a module's URL even when Sidebar
 * correctly hid the link — same underlying page-level gate blocked the
 * data either way, but this closes the same "shouldn't even be
 * suggested" gap Sidebar's own fix closed.
 */
export function CommandPalette({
  open,
  onOpenChange,
  navItems,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navItems: NavItem[];
}) {
  const router = useRouter();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 pt-[15vh]"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-border bg-background shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Command palette">
          <Command.Input
            placeholder="Type a command or search..."
            className="w-full border-b border-border px-4 py-3 text-body outline-none"
          />
          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="p-4 text-center text-small text-neutral-500">
              No results found.
            </Command.Empty>

            <Command.Group heading="Navigate" className="px-2 py-1 text-caption text-neutral-500">
              {navItems.map((item) => (
                <Command.Item
                  key={item.href}
                  onSelect={() => go(item.href)}
                  className="cursor-pointer rounded-md px-2 py-2 text-small data-[selected=true]:bg-neutral-100"
                >
                  Open {item.label}
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group heading="Account" className="px-2 py-1 text-caption text-neutral-500">
              <Command.Item
                onSelect={() => void signOut()}
                className="cursor-pointer rounded-md px-2 py-2 text-small data-[selected=true]:bg-neutral-100"
              >
                Sign out
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
