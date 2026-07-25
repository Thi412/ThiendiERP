"use client";

import Link from "next/link";
import { Bell, Search, Bot } from "lucide-react";
import { signOut } from "@/lib/auth/actions";

/**
 * Header — SRS-006 §7: Logo -> Search -> Command Palette -> Notification ->
 * AI Copilot -> Profile, in that order, on every screen.
 */
export function Header({
  email,
  roleName,
  unreadNotifications,
  onOpenCommandPalette,
}: {
  email: string;
  roleName: string | null;
  unreadNotifications: number;
  onOpenCommandPalette: () => void;
}) {
  return (
    <header className="flex h-[72px] items-center gap-4 border-b border-border px-6">
      <Link href="/dashboard" className="text-h4 font-semibold">
        Thiên Di OS
      </Link>

      <button
        onClick={onOpenCommandPalette}
        className="flex flex-1 max-w-md items-center gap-2 rounded-md border border-border bg-neutral-50 px-3 py-1.5 text-small text-neutral-500 hover:bg-neutral-100"
      >
        <Search size={14} />
        <span>Search, or press Ctrl+K...</span>
      </button>

      <div className="ml-auto flex items-center gap-4">
        <button
          aria-label="Notifications"
          className="relative rounded-md p-2 text-neutral-700 hover:bg-neutral-100"
        >
          <Bell size={18} />
          {unreadNotifications > 0 && (
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-danger" />
          )}
        </button>

        <button
          aria-label="AI Copilot"
          className="rounded-md p-2 text-neutral-700 hover:bg-neutral-100"
        >
          <Bot size={18} />
        </button>

        <div className="flex items-center gap-3 border-l border-border pl-4">
          <div className="text-right text-small leading-tight">
            <div className="font-medium">{email}</div>
            <div className="text-caption text-neutral-500">{roleName ?? "No role"}</div>
          </div>
          <form action={signOut}>
            <button type="submit" className="text-small text-primary underline">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
