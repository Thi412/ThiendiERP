-- Migration 090: expose the new `archived` column (migration 089)
-- through documents.hub_entries -- the view needs recreating since
-- Postgres views don't pick up new source columns automatically.
drop view documents.hub_entries;

create view documents.hub_entries
with (security_invoker = true)
as
select
  f.id,
  f.version,
  f.bucket,
  f.storage_path,
  f.original_filename,
  f.mime_type,
  f.size_bytes,
  f.ai_verification_status,
  f.country,
  f.expiry_date,
  f.issue_date,
  f.tags,
  f.ocr_status,
  f.ai_indexed,
  f.archived,
  f.uploaded_by,
  f.uploaded_at,

  cii.id as checklist_instance_item_id,
  cii.label as document_label,
  cii.document_type,
  cii.status as item_status,
  cii.is_required,

  ci.id as checklist_instance_id,
  ci.module,
  ci.owner_type as entity_type,
  ci.owner_id as entity_id,
  ci.company_id as owner_company_id,
  ci.branch_id as owner_branch_id,

  coalesce(edu.full_name, imm.applicant_name) as entity_name,
  coalesce(edu.student_code, imm.case_number) as entity_code

from documents.uploaded_files f
join documents.checklist_instance_items cii on cii.id = f.checklist_instance_item_id
join documents.checklist_instances ci on ci.id = cii.checklist_instance_id
left join education.students edu on ci.owner_type = 'education_enrollment' and edu.id = ci.owner_id
left join immigration.cases imm on ci.owner_type = 'immigration_case' and imm.id = ci.owner_id
where f.deleted_at is null;

grant select on documents.hub_entries to authenticated;
