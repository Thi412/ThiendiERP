import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "Thiên Di OS",
  description: "AI-first Enterprise Operating System for Thiên Di Education & Immigration",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="font-sans">
        {/* Dark Mode is mandatory per SRS-006 §18 — wired from Phase 1. */}
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {/* Toast (SRS-006 §11) is mounted once, globally, so any Server
              Action or module can surface a notification via useToast()
              without re-mounting a provider per page. */}
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
