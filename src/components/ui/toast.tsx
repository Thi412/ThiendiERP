"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Toast — SRS-006 §11: Success/Info/Warning/Error, all visually consistent,
 * used platform-wide instead of ad hoc pop-ups (SRS-006 §11: "avoid
 * unnecessary pop-ups"). Deliberately a small custom context rather than a
 * full Radix Toast primitive, to keep Phase 1's dependency footprint light —
 * swapping the internals for @radix-ui/react-toast later (for its
 * swipe-to-dismiss/live-region behavior) would not change this file's
 * public API (`useToast()`), so no consuming module would need to change.
 */

export type ToastVariant = "success" | "info" | "warning" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: "border-success/30 bg-success/5",
  info: "border-info/30 bg-info/5",
  warning: "border-warning/30 bg-warning/5",
  danger: "border-danger/30 bg-danger/5",
};

const AUTO_DISMISS_MS = 5000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const toast = React.useCallback(
    (input: ToastInput) => {
      const id = crypto.randomUUID();
      setToasts((current) => [...current, { id, variant: "info", ...input }]);
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto w-80 rounded-md border p-3 shadow-sm transition-all duration-150",
              VARIANT_STYLES[t.variant ?? "info"],
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-small font-medium">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-caption text-neutral-700">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-neutral-500 hover:text-foreground"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);

  if (!context) {
    throw new Error("useToast() must be used within <ToastProvider>.");
  }

  return context;
}
