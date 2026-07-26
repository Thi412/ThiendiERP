import { createClient } from "@/lib/supabase/server";
import type { Student, Enrollment } from "./types";

/** The Student for an Opportunity's signed Contract, if Education has processed the ContractSigned event (and it had an education line item). */
export async function getStudentForOpportunity(opportunityId: string): Promise<Student | null> {
  const supabase = await createClient();

  const { data: student, error } = await supabase
    .schema("education")
    .from("students")
    .select("id, opportunity_id, contract_id, student_code, full_name, email, phone, status, enrolled_at")
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Student: ${error.message}`);
  }

  if (!student) {
    return null;
  }

  const { data: enrollments, error: enrollmentsError } = await supabase
    .schema("education")
    .from("enrollments")
    .select("id, course_name, status")
    .eq("student_id", student.id);

  if (enrollmentsError) {
    throw new Error(`Failed to load Enrollments: ${enrollmentsError.message}`);
  }

  const mappedEnrollments: Enrollment[] = (enrollments ?? []).map((row) => ({
    id: row.id,
    courseName: row.course_name,
    status: row.status,
  }));

  return {
    id: student.id,
    opportunityId: student.opportunity_id,
    contractId: student.contract_id,
    studentCode: student.student_code,
    fullName: student.full_name,
    email: student.email,
    phone: student.phone,
    status: student.status,
    enrolledAt: student.enrolled_at,
    enrollments: mappedEnrollments,
  };
}

export interface StudentListFilters {
  search?: string;
  status?: Student["status"];
  sortBy?: "created_at" | "full_name" | "status";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface StudentListResult {
  students: Student[];
  totalCount: number;
}

function toStudent(row: {
  id: string;
  opportunity_id: string;
  contract_id: string;
  student_code: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: Student["status"];
  enrolled_at: string;
}): Student {
  return {
    id: row.id,
    opportunityId: row.opportunity_id,
    contractId: row.contract_id,
    studentCode: row.student_code,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    enrolledAt: row.enrolled_at,
    enrollments: [],
  };
}

/** Student List — CRM Core phase, Milestone 8. Mirrors getLeads()/getOpportunitiesList() exactly: search/filter/sort/pagination, all server-side, RLS-scoped. */
export async function getStudentsList(filters: StudentListFilters = {}): Promise<StudentListResult> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .schema("education")
    .from("students")
    .select("id, opportunity_id, contract_id, student_code, full_name, email, phone, status, enrolled_at", {
      count: "exact",
    });

  if (filters.search) {
    const term = filters.search.replace(/[%_]/g, "").trim();
    if (term) {
      query = query.or(`full_name.ilike.%${term}%,student_code.ilike.%${term}%,email.ilike.%${term}%`);
    }
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  query = query.order(filters.sortBy ?? "created_at", { ascending: filters.sortDir === "asc" }).range(from, to);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load Students: ${error.message}`);
  }

  return { students: (data ?? []).map(toStudent), totalCount: count ?? 0 };
}

/** A single Student by id, with Enrollments — for the Student Detail page. */
export async function getStudent(studentId: string): Promise<Student | null> {
  const supabase = await createClient();

  const { data: student, error } = await supabase
    .schema("education")
    .from("students")
    .select("id, opportunity_id, contract_id, student_code, full_name, email, phone, status, enrolled_at")
    .eq("id", studentId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load Student: ${error.message}`);
  }

  if (!student) {
    return null;
  }

  const { data: enrollments, error: enrollmentsError } = await supabase
    .schema("education")
    .from("enrollments")
    .select("id, course_name, status")
    .eq("student_id", studentId);

  if (enrollmentsError) {
    throw new Error(`Failed to load Enrollments: ${enrollmentsError.message}`);
  }

  return {
    ...toStudent(student),
    enrollments: (enrollments ?? []).map((row) => ({ id: row.id, courseName: row.course_name, status: row.status })),
  };
}
