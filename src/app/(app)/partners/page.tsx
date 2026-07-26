import Link from "next/link";
import { getPartners } from "@/features/partners/queries";
import { PARTNER_TYPE_LABEL } from "@/features/partners/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CreatePartnerForm } from "@/components/partners/create-partner-form";
import { buttonVariants } from "@/components/ui/button";

/** Partner List — CRM Core continuation, Milestone 11. */
export default async function PartnersPage() {
  const partners = await getPartners();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">Partners</h1>
          <p className="mt-1 text-body text-neutral-700">Agents, referral sources, and affiliates.</p>
        </div>
        <Link href="/partners/universities" className={buttonVariants({ variant: "outline" })}>
          Universities
        </Link>
      </div>

      <CreatePartnerForm />

      {partners.length === 0 ? (
        <EmptyState title="No Partners yet" description="Create your first Partner to get started." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Default Commission</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {partners.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <Link href={`/partners/${p.id}`} className="font-medium text-primary hover:underline">
                    {p.name}
                  </Link>
                </TableCell>
                <TableCell>{PARTNER_TYPE_LABEL[p.partnerType]}</TableCell>
                <TableCell>{p.defaultCommissionRate}%</TableCell>
                <TableCell>
                  <Badge variant={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
