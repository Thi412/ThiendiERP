-- ============================================================================
-- Migration 051: Checklist Template Management functions.
-- Refs: SRS-026's own "dynamic configuration without code changes"
-- requirement, now getting a real UI on top of the mechanism this
-- codebase already proved (this round's verification created templates
-- via direct SQL as a CEO — see README's SRS-026 verification table).
--
-- NO SCHEMA CHANGES. Both functions operate purely on
-- documents.checklist_templates / documents.checklist_template_items,
-- exactly as they already exist (migration 042) — "Versioning" is
-- achieved WITHOUT a version column: a template "family" is the set of
-- rows sharing (company_id, module, name), ordered by created_at: the
-- Nth-oldest row IS version N. Cloning creates a new row in the same
-- family; activating a family member deactivates every other member of
-- that same family, so documents.create_checklist_instance()'s own
-- matching query (migration 044, unchanged) never has to break a tie
-- between two active versions of the same named template.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- documents.clone_checklist_template() — "Edit as new version." Creates a
-- new DRAFT (is_active = false) in the same family, copying every item
-- from the source. The draft can then be edited (plain UPDATE/DELETE/
-- INSERT against checklist_template_items — no new function needed for
-- that, the existing RLS-covered table operations are enough) before
-- being activated.
-- ----------------------------------------------------------------------------
create or replace function documents.clone_checklist_template(
  p_source_template_id uuid,
  p_new_name            text default null
)
returns uuid
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_source  documents.checklist_templates%rowtype;
  v_new_id  uuid;
  v_item    record;
begin
  if not core.current_role_has_permission('documents.checklist.manage_templates') then
    raise exception 'Missing permission: documents.checklist.manage_templates';
  end if;

  select * into v_source from documents.checklist_templates where id = p_source_template_id;

  if not found then
    raise exception 'Template % not found, or not visible to you.', p_source_template_id;
  end if;

  insert into documents.checklist_templates (
    company_id, module, name, description, criteria, is_active, created_by
  ) values (
    v_source.company_id, v_source.module, coalesce(p_new_name, v_source.name), v_source.description,
    v_source.criteria, false, core.current_user_id()
  )
  returning id into v_new_id;

  for v_item in
    select * from documents.checklist_template_items where template_id = p_source_template_id order by sort_order
  loop
    insert into documents.checklist_template_items (
      template_id, label, description, document_type, is_required, sort_order, due_in_days
    ) values (
      v_new_id, v_item.label, v_item.description, v_item.document_type, v_item.is_required, v_item.sort_order,
      v_item.due_in_days
    );
  end loop;

  return v_new_id;
end;
$$;

grant execute on function documents.clone_checklist_template(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- documents.activate_checklist_template() — atomically deactivates every
-- OTHER template in the same (company_id, module, name) family before
-- activating this one, so exactly one version per family is ever active
-- at a time.
-- ----------------------------------------------------------------------------
create or replace function documents.activate_checklist_template(p_template_id uuid)
returns void
language plpgsql
security invoker
set search_path = documents, core, public
as $$
declare
  v_template documents.checklist_templates%rowtype;
begin
  if not core.current_role_has_permission('documents.checklist.manage_templates') then
    raise exception 'Missing permission: documents.checklist.manage_templates';
  end if;

  select * into v_template from documents.checklist_templates where id = p_template_id and deleted_at is null;

  if not found then
    raise exception 'Template % not found, or not visible to you.', p_template_id;
  end if;

  update documents.checklist_templates
  set is_active = false, updated_at = now(), updated_by = core.current_user_id()
  where company_id = v_template.company_id
    and module = v_template.module
    and name = v_template.name
    and id <> p_template_id
    and is_active
    and deleted_at is null;

  update documents.checklist_templates
  set is_active = true, updated_at = now(), updated_by = core.current_user_id()
  where id = p_template_id;

  if not found then
    raise exception 'Not permitted to activate template %, or it no longer exists.', p_template_id;
  end if;
end;
$$;

grant execute on function documents.activate_checklist_template(uuid) to authenticated;
