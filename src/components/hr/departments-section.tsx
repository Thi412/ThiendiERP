"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Department } from "@/features/hr/types";
import { createDepartment } from "@/features/hr/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function DepartmentsSection({ departments, canCreate }: { departments: Department[]; canCreate: boolean }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    startTransition(async () => {
      const result = await createDepartment(name);
      if (result.success) {
        toast({ title: "Department created", variant: "success" });
        setName("");
        setCreating(false);
        router.refresh();
      } else {
        toast({ title: "Could not create Department", description: result.error, variant: "danger" });
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Departments</CardTitle>
        {canCreate && !creating && (
          <Button size="sm" onClick={() => setCreating(true)}>
            New Department
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {creating && (
          <form onSubmit={submit} className="flex items-end gap-2 rounded-md border border-border p-4">
            <div className="flex flex-col gap-1">
              <label className="text-caption text-neutral-500">Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="w-56" />
            </div>
            <Button type="submit" size="sm" disabled={isPending || !name.trim()}>
              {isPending ? "Creating..." : "Create"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </form>
        )}

        {departments.length === 0 ? (
          <p className="text-small text-neutral-500">No Departments yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {departments.map((d) => (
              <Badge key={d.id} variant={d.status === "active" ? "success" : "neutral"}>
                {d.name}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
