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
