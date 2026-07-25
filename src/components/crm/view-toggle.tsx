"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ViewToggle() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentView = searchParams.get("view") ?? "table";

  function setView(view: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", view);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex gap-1 rounded-md border border-border p-1">
      {(["table", "kanban"] as const).map((view) => (
        <button
          key={view}
          type="button"
          onClick={() => setView(view)}
          className={cn(
            "rounded px-3 py-1 text-small capitalize",
            currentView === view ? "bg-primary/10 text-primary" : "text-neutral-600 hover:bg-neutral-100",
          )}
        >
          {view}
        </button>
      ))}
    </div>
  );
}
