-- ============================================================================
-- Migration 043: RLS policies + grants for the documents schema.
-- Refs: PROJECT_DOCUMENTATION.md §9 (canonical four-layer RLS strategy).
--
-- service_role grants included directly here (the lesson from the Finance
-- round, applied consistently since Education's round): the Event Bus
-- dispatcher and any module's SECURITY DEFINER function calling into this
-- schema need real grants, not just the calling function's own privilege.
-- ============================================================================

grant usage on schema documents to authenticated;
grant select, insert, update on all tables in schema documents to authenticated;
alter default privileges in schema documents grant select, insert, update on tables to authenticated;

grant usage on schema documents to service_role;
grant select, insert, update on all tables in schema documents to service_role;
alter default privileges in schema documents grant select, insert, update on tables to service_role;

alter table documents.checklist_templates enable row level security;
alter table documents.checklist_template_items enable row level security;
alter table documents.checklist_instances enable row level security;
alter table documents.checklist_instance_items enable row level security;
alter table documents.uploaded_files enable row level security;

-- ----------------------------------------------------------------------------
-- checklist_templates / checklist_template_items — SRS-024-style config
-- data: readable by anyone who can use the checklist feature at all
-- (documents.checklist.view), editable only by a dedicated
-- documents.checklist.manage_templates permission — same "view vs. manage"
-- split already used for core.roles/core.permissions vs. Settings' editing
-- screens.
-- ----------------------------------------------------------------------------
create policy checklist_templates_select on documents.checklist_templates
  for select
  to authenticated
  using (
    core.current_role_has_permission('documents.checklist.view')
    and deleted_at is null
    and company_id = core.current_company_id()
  );

create policy checklist_templates_insert on documents.checklist_templates
  for insert
  to authenticated
  with check (
    core.current_role_has_permission('documents.checklist.manage_templates')
    and company_id = core.current_company_id()
  );

create policy checklist_templates_update on documents.checklist_templates
  for update
  to authenticated
  using (
    core.current_role_has_permission('documents.checklist.manage_templates')
    and company_id = core.current_company_id()
  )
  with check (company_id = core.current_company_id());

create policy checklist_template_items_select on documents.checklist_template_items
  for select
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_templates t
      where t.id = template_id
        and core.current_role_has_permission('documents.checklist.view')
        and t.company_id = core.current_company_id()
    )
  );

create policy checklist_template_items_insert on documents.checklist_template_items
  for insert
  to authenticated
  with check (
    exists (
      select 1 from documents.checklist_templates t
      where t.id = template_id
        and core.current_role_has_permission('documents.checklist.manage_templates')
        and t.company_id = core.current_company_id()
    )
  );

create policy checklist_template_items_update on documents.checklist_template_items
  for update
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_templates t
      where t.id = template_id
        and core.current_role_has_permission('documents.checklist.manage_templates')
        and t.company_id = core.current_company_id()
    )
  );

create policy checklist_template_items_delete on documents.checklist_template_items
  for delete
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_templates t
      where t.id = template_id
        and core.current_role_has_permission('documents.checklist.manage_templates')
        and t.company_id = core.current_company_id()
    )
  );

grant delete on documents.checklist_template_items to authenticated;

-- ----------------------------------------------------------------------------
-- checklist_instances / checklist_instance_items — Layer 1+2+3 only (no
-- ownership column: whoever handles a Case/Enrollment within their branch
-- needs to see its checklist, same reasoning as finance.invoices/
-- education.students). INSERT is event/function-driven only
-- (documents.create_checklist_instance(), migration 044) — no direct
-- client INSERT policy for the instance itself, matching Invoice/Student/
-- Case's identical "created only by the trusted function" design.
-- ----------------------------------------------------------------------------
create policy checklist_instances_select on documents.checklist_instances
  for select
  to authenticated
  using (
    core.current_role_has_permission('documents.checklist.view')
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  );

create policy checklist_instance_items_select on documents.checklist_instance_items
  for select
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_instances ci
      where ci.id = checklist_instance_id
        and core.current_role_has_permission('documents.checklist.view')
        and ci.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or ci.branch_id = core.current_branch_id()
        )
    )
  );

-- Updating an item's status (upload/verify/reject) IS a legitimate
-- `authenticated`-role action — gated on documents.checklist.upload
-- (marking uploaded) or documents.checklist.verify (marking verified/
-- rejected), both checked explicitly inside the functions that perform
-- these transitions (migration 044), not just by this RLS floor — the
-- same "explicit permission check inside the function, not just the RLS
-- view/branch floor" lesson from every prior module in this codebase.
create policy checklist_instance_items_update on documents.checklist_instance_items
  for update
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_instances ci
      where ci.id = checklist_instance_id
        and ci.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or ci.branch_id = core.current_branch_id()
        )
    )
  )
  with check (true);

-- ----------------------------------------------------------------------------
-- uploaded_files — visibility inherits from the parent instance item
-- (matches SRS-025 §15's "child record's permission is the parent's"
-- pattern). INSERT is a real `authenticated` action (a human uploads a
-- file), gated by documents.checklist.upload, checked inside the upload
-- function itself.
-- ----------------------------------------------------------------------------
create policy uploaded_files_select on documents.uploaded_files
  for select
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_instance_items cii
      join documents.checklist_instances ci on ci.id = cii.checklist_instance_id
      where cii.id = checklist_instance_item_id
        and core.current_role_has_permission('documents.checklist.view')
        and ci.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or ci.branch_id = core.current_branch_id()
        )
    )
  );

create policy uploaded_files_insert on documents.uploaded_files
  for insert
  to authenticated
  with check (
    exists (
      select 1 from documents.checklist_instance_items cii
      join documents.checklist_instances ci on ci.id = cii.checklist_instance_id
      where cii.id = checklist_instance_item_id
        and core.current_role_has_permission('documents.checklist.upload')
        and ci.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or ci.branch_id = core.current_branch_id()
        )
    )
  );

-- AI verification writes back to the SAME row via UPDATE (ai_verification_status/notes) — gated identically.
create policy uploaded_files_update on documents.uploaded_files
  for update
  to authenticated
  using (
    exists (
      select 1 from documents.checklist_instance_items cii
      join documents.checklist_instances ci on ci.id = cii.checklist_instance_id
      where cii.id = checklist_instance_item_id
        and ci.company_id = core.current_company_id()
        and (
          core.current_cross_branch_visible()
          or ci.branch_id = core.current_branch_id()
        )
    )
  );
