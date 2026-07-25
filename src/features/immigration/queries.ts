import { createClient } from "@/lib/supabase/server";
import type { ImmigrationCase } from "./types";

/** The Immigration Case for an Opportunity's signed Contract, if Immigration has processed the ContractSigned event (and it had an immigration line item). */
export async function getCaseForOpportunity(opportunityId: string): Promise<ImmigrationCase | null> {
  const supabase = await createClient();

  const { data: caseRow, error } = await supabase
    .schema("immigration")
    .from("cases")
    .select("id, opportunity_id, contract_id, case_number, applicant_name, applicant_email, applicant_phone, status, created_at")
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Immigration Case: ${error.message}`);
  }

  if (!caseRow) {
    return null;
  }

  return {
    id: caseRow.id,
    opportunityId: caseRow.opportunity_id,
    contractId: caseRow.contract_id,
    caseNumber: caseRow.case_number,
    applicantName: caseRow.applicant_name,
    applicantEmail: caseRow.applicant_email,
    applicantPhone: caseRow.applicant_phone,
    status: caseRow.status,
    createdAt: caseRow.created_at,
  };
}
