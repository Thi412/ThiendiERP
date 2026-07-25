"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { CommandPalette } from "./command-palette";
import { AICopilotPanel } from "./ai-copilot-panel";

/**
 * AppShell — Phase 1 Workstream E. The full protected-area chrome: Sidebar
 * + Header + main content + AI Copilot panel + Command Palette, per
 * SRS-006's layout spec (§5–§7, §14, §21). (app)/layout.tsx (a Server
 * Component) resolves auth/role/branch/notifications once and passes the
 * plain data this component needs — AppShell itself only owns UI state
 * (is the command palette open), never data-fetching.
 */
export function AppShell({
  email,
  roleName,
  unreadNotifications,
  children,
}: {
  email: string;
  roleName: string | null;
  unreadNotifications: number;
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
        <Sidebar />

        <main className="flex-1 overflow-y-auto p-6">{children}</main>

        <AICopilotPanel />
      </div>

      <CommandPalette open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen} />
    </div>
  );
}
