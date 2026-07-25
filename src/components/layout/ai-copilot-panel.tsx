import { Bot } from "lucide-react";

/**
 * AI Copilot Panel — SRS-006 §14: "Mọi màn hình đều có AI Assistant" (every
 * screen has an AI Assistant), consistently positioned as the right-hand
 * ~25% panel (matching the layout ratio already used throughout the CRM
 * screen specs, e.g. SRS-008 §3, SRS-009 §3). This is a structural stub —
 * real per-module AI content (Lead Score, Risk Analysis, etc.) arrives with
 * each module's own phase, routed through the AI Gateway (SRS-019); this
 * component only proves the panel itself is a consistent, always-present
 * fixture of the shell, per SRS-006 §2 ("AI First: AI luôn xuất hiện như
 * Copilot").
 */
export function AICopilotPanel() {
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-l border-border p-4 lg:flex">
      <div className="mb-3 flex items-center gap-2 text-small font-semibold">
        <Bot size={16} className="text-primary" />
        AI Copilot
      </div>
      <p className="text-small text-neutral-500">
        Context-aware suggestions for this screen appear here once the
        relevant module (and its AI Gateway integration, SRS-019) is built.
      </p>
    </aside>
  );
}
