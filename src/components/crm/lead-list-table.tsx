"use client";

import { useState } from "react";
import Link from "next/link";
import type { Lead } from "@/features/crm/types";
import { LEAD_STATUS_LABEL, LEAD_STATUS_BADGE_VARIANT } from "@/features/crm/types";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Bulk selection — CRM Core phase, Milestone 2, explicitly UI-only per
 * this milestone's own scope ("Bulk selection (UI only, no bulk actions
 * yet)"). Selecting rows only shows a count; there is deliberately no
 * action bar wired to it yet — that's future work once a real bulk
 * action (e.g., bulk reassign) is scoped and approved.
 */
export function LeadListTable({ leads }: { leads: Lead[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggleAll() {
    setSelected(selected.size === leads.length ? new Set() : new Set(leads.map((l) => l.id)));
  }

  function toggleOne(id: string) {
    const next = new Set(selected);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelected(next);
  }

  return (
    <div className="flex flex-col gap-2">
      {selected.size > 0 && (
        <div className="rounded-md bg-primary/10 px-3 py-2 text-small text-primary">
          {selected.size} lead{selected.size === 1 ? "" : "s"} selected
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <input
                type="checkbox"
                checked={leads.length > 0 && selected.size === leads.length}
                onChange={toggleAll}
                className="h-4 w-4 accent-primary"
                aria-label="Select all leads"
              />
            </TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id}>
              <TableCell>
                <input
                  type="checkbox"
                  checked={selected.has(lead.id)}
                  onChange={() => toggleOne(lead.id)}
                  className="h-4 w-4 accent-primary"
                  aria-label={`Select ${lead.fullName}`}
                />
              </TableCell>
              <TableCell>
                <Link href={`/crm/${lead.id}`} className="font-medium text-primary hover:underline">
                  {lead.fullName}
                </Link>
              </TableCell>
              <TableCell className="capitalize text-neutral-700">{lead.source.replace("_", " ")}</TableCell>
              <TableCell>
                <Badge variant={LEAD_STATUS_BADGE_VARIANT[lead.status]}>{LEAD_STATUS_LABEL[lead.status]}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {lead.tags.slice(0, 3).map((tag) => (
                    <Badge key={tag} variant="info">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-neutral-500">{new Date(lead.createdAt).toLocaleDateString()}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
