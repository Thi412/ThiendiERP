import type { ChecklistInstance } from "@/features/documents/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ChecklistItemRow } from "./checklist-item-row";

/**
 * SRS-026's "Progress tracking" and "Dashboard widgets" requirements — the
 * percentage here is the same number a future dashboard widget would
 * aggregate across many instances; computed once, simply, from the items
 * already fetched (no separate Postgres function needed for this).
 */
export function ChecklistCard({
  instance,
  revalidatePathTarget,
}: {
  instance: ChecklistInstance;
  revalidatePathTarget: string;
}) {
  const requiredItems = instance.items.filter((item) => item.isRequired);
  const verifiedRequired = requiredItems.filter((item) => item.status === "verified").length;
  const progress = requiredItems.length > 0 ? Math.round((verifiedRequired / requiredItems.length) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Document Checklist</CardTitle>
        <Badge variant={instance.status === "completed" ? "success" : "info"}>
          {instance.status === "completed" ? "Completed" : `${progress}% complete`}
        </Badge>
      </CardHeader>
      <CardContent>
        <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full bg-primary transition-all duration-150" style={{ width: `${progress}%` }} />
        </div>

        {instance.items.map((item) => (
          <ChecklistItemRow key={item.id} item={item} revalidatePathTarget={revalidatePathTarget} />
        ))}
      </CardContent>
    </Card>
  );
}
