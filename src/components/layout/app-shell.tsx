"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { CommandPalette } from "./command-palette";
import { AICopilotPanel } from "./ai-copilot-panel";
import type { NavItem } from "./nav-items";

/**
 * AppShell — Phase 1 Workstream E. The full protected-area chrome: Sidebar
 * + Header + main content + AI Copilot panel + Command Palette, per
 * SRS-006's layout spec (§5–§7, §14, §21). (app)/layout.tsx (a Server
 * Component) resolves auth/role/branch/notifications once and passes the
 * plain data this component needs — AppShell itself only owns UI state
 * (is the command palette open), never data-fetching.
 *
 * `navItems` (RBAC navigation audit) — already filtered server-side by
 * the layout against the caller's real permissions; Sidebar renders
 * exactly this list, never the full NAV_ITEMS constant directly.
 */
export function AppShell({
  email,
  roleName,
  unreadNotifications,
  navItems,
  children,
}: {
  email: string;
  roleName: string | null;
  unreadNotifications: number;
  navItems: NavItem[];
  children: ReactNode;
}) {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  return (
    <div className="flex h-screen flex-col">
      <Header
        email={email}
        roleName={roleName}
        unreadNotifications={unreadNotifications}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar items={navItems} />

        <main className="flex-1 overflow-y-auto p-6">{children}</main>

        <AICopilotPanel />
      </div>

      <CommandPalette open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen} navItems={navItems} />
    </div>
  );
}
