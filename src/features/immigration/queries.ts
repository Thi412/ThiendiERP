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

export interface CaseListFilters {
  search?: string;
  status?: ImmigrationCase["status"];
  sortBy?: "created_at" | "applicant_name" | "status";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface CaseListResult {
  cases: ImmigrationCase[];
  totalCount: number;
}

function toCase(row: {
  id: string;
  opportunity_id: string;
  contract_id: string;
  case_number: string;
  applicant_name: string;
  applicant_email: string | null;
  applicant_phone: string | null;
  status: ImmigrationCase["status"];
  created_at: string;
}): ImmigrationCase {
  return {
    id: row.id,
    opportunityId: row.opportunity_id,
    contractId: row.contract_id,
    caseNumber: row.case_number,
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    applicantPhone: row.applicant_phone,
    status: row.status,
    createdAt: row.created_at,
  };
}

/** Case List — CRM Core phase, Milestone 9. Mirrors getStudentsList() exactly. */
export async function getCasesList(filters: CaseListFilters = {}): Promise<CaseListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("immigration")
    .from("cases")
    .select(
      "id, opportunity_id, contract_id, case_number, applicant_name, applicant_email, applicant_phone, status, created_at",
      { count: "exact" },
    );

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.or(`applicant_name.ilike.%${term}%,case_number.ilike.%${term}%,applicant_email.ilike.%${term}%`);
    }
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  query = query.order(filters.sortBy ?? "created_at", { ascending: filters.sortDir === "asc" }).range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Cases: ${error.message}`);
  }

  return { cases: (data ?? []).map(toCase), totalCount: count ?? 0 };
}

/** A single Case by id — for the Case Detail page. */
export async function getCase(caseId: string): Promise<ImmigrationCase | null> {
  const supabase = await createClient();

  const { data: caseRow, error } = await supabase
    .schema("immigration")
    .from("cases")
    .select(
      "id, opportunity_id, contract_id, case_number, applicant_name, applicant_email, applicant_phone, status, created_at",
    )
    .eq("id", caseId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Case: ${error.message}`);
  }

  return caseRow ? toCase(caseRow) : null;
}
