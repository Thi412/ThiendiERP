import { notFound } from "next/navigation";
import Link from "next/link";
import { getOpportunity, getAssignableUsers } from "@/features/crm/queries";
import { OPPORTUNITY_STATUS_LABEL, OPPORTUNITY_STATUS_BADGE_VARIANT } from "@/features/crm/types";
import { getQuotationsForOpportunity } from "@/features/crm/quotations/queries";
import { getContractForOpportunity } from "@/features/crm/contracts/queries";
import { getInvoiceForOpportunity } from "@/features/finance/queries";
import { getStudentForOpportunity } from "@/features/education/queries";
import { getCaseForOpportunity } from "@/features/immigration/queries";
import { getChecklistForOwner } from "@/features/documents/queries";
import { hasPermission } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CreateQuotationForm } from "@/components/crm/create-quotation-form";
import { QuotationCard } from "@/components/crm/quotation-card";
import { ContractCard } from "@/components/crm/contract-card";
import { InvoiceCard } from "@/components/finance/invoice-card";
import { StudentCard } from "@/components/education/student-card";
import { ImmigrationCaseCard } from "@/components/immigration/immigration-case-card";
import { ChecklistCard } from "@/components/documents/checklist-card";
import { OpportunityReassignForm } from "@/components/crm/opportunity-reassign-form";
import { OpportunityNotesEditor, OpportunityCloseDateEditor } from "@/components/crm/opportunity-meta-editors";
import { ActivitiesSection } from "@/components/activities/activities-section";
import { getActivitiesForOwner } from "@/features/activities/queries";
import { TimelineSection } from "@/components/timeline/timeline-section";
import { getTimeline } from "@/features/timeline/queries";

/**
 * Opportunity Detail — SRS-013/SRS-011 (amended) don't yet have a dedicated
 * screen spec for this exact view (the Pipeline Board, SRS-011, is future
 * work); this is the minimal workspace an Opportunity needs right now: see
 * its Quotations, create a new one, and move one through
 * Send -> Accept/Reject.
 */
export default async function OpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const opportunity = await getOpportunity(id);

  if (!opportunity) {
    notFound();
  }

  const quotations = await getQuotationsForOpportunity(id);
  const contract = await getContractForOpportunity(id);
  const invoice = await getInvoiceForOpportunity(id);
  const student = await getStudentForOpportunity(id);
  const immigrationCase = await getCaseForOpportunity(id);
  const studentChecklist = student ? await getChecklistForOwner("education_enrollment", student.id) : null;
  const caseChecklist = immigrationCase
    ? await getChecklistForOwner("immigration_case", immigrationCase.id)
    : null;
  const timelinePage = await getTimeline("opportunity", id);
  const activities = await getActivitiesForOwner("opportunity", id);
  const canReassign = await hasPermission("crm.opportunity.reassign");
  const assignableUsers = await getAssignableUsers();
  const assignedUser = assignableUsers.find((u) => u.id === opportunity.assignedTo);
  const actorNames = Object.fromEntries(assignableUsers.map((u) => [u.id, u.fullName ?? u.email]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-h1">{opportunity.name}</h1>
          {opportunity.leadId && (
            <Link href={`/crm/${opportunity.leadId}`} className="mt-1 text-small text-primary hover:underline">
              ← Back to originating Lead
            </Link>
          )}
        </div>
        <Badge variant={OPPORTUNITY_STATUS_BADGE_VARIANT[opportunity.status]}>
          {OPPORTUNITY_STATUS_LABEL[opportunity.status]}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-caption text-neutral-500">Expected value</p>
              <p className="font-medium">
                {opportunity.estimatedValue !== null
                  ? new Intl.NumberFormat("vi-VN", { style: "currency", currency: opportunity.currency }).format(
                      opportunity.estimatedValue,
                    )
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Probability</p>
              <p className="font-medium">{opportunity.probability}%</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Assigned consultant</p>
              <p className="font-medium">{assignedUser?.fullName ?? assignedUser?.email ?? "Unassigned"}</p>
            </div>
            <div>
              <p className="text-caption text-neutral-500">Linked Lead</p>
              {opportunity.leadId ? (
                <Link href={`/crm/${opportunity.leadId}`} className="font-medium text-primary hover:underline">
                  View Lead
                </Link>
              ) : (
                <p className="font-medium">—</p>
              )}
            </div>
          </div>

          <OpportunityCloseDateEditor opportunityId={id} expectedCloseDate={opportunity.expectedCloseDate} />
          <OpportunityNotesEditor opportunityId={id} notes={opportunity.notes} />

          {canReassign && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <span className="text-small font-medium">Reassign to</span>
              <OpportunityReassignForm
                opportunityId={id}
                currentAssignedTo={opportunity.assignedTo}
                users={assignableUsers}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <TimelineSection
        aggregateType="opportunity"
        aggregateId={id}
        initialEntries={timelinePage.entries}
        initialCursor={timelinePage.nextCursor}
        actorNames={actorNames}
      />

      <ActivitiesSection
        ownerType="opportunity"
        ownerId={id}
        activities={activities}
        revalidatePathTarget={`/crm/opportunities/${id}`}
      />

      {invoice && (
        <section className="flex flex-col gap-4">
          <h2 className="text-h3">Invoice</h2>
          <InvoiceCard invoice={invoice} />
        </section>
      )}

      {student && (
        <section className="flex flex-col gap-4">
          <h2 className="text-h3">Student</h2>
          <StudentCard student={student} />
        </section>
      )}

      {studentChecklist && (
        <section className="flex flex-col gap-4">
          <ChecklistCard instance={studentChecklist} revalidatePathTarget={`/crm/opportunities/${id}`} />
        </section>
      )}

      {immigrationCase && (
        <section className="flex flex-col gap-4">
          <h2 className="text-h3">Immigration Case</h2>
          <ImmigrationCaseCard immigrationCase={immigrationCase} />
        </section>
      )}

      {caseChecklist && (
        <section className="flex flex-col gap-4">
          <ChecklistCard instance={caseChecklist} revalidatePathTarget={`/crm/opportunities/${id}`} />
        </section>
      )}

      {contract && (
        <section className="flex flex-col gap-4">
          <h2 className="text-h3">Contract</h2>
          <ContractCard contract={contract} opportunityId={id} />
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-h3">Quotations</h2>

        {quotations.length === 0 ? (
          <EmptyState
            title="No Quotations yet"
            description="Create the first Quotation for this Opportunity below."
          />
        ) : (
          quotations.map((quotation) => (
            <QuotationCard key={quotation.id} quotation={quotation} opportunityId={id} />
          ))
        )}

        <CreateQuotationForm opportunityId={id} />
      </section>
    </div>
  );
}
