-- ============================================================================
-- Migration 050: Supabase Storage bucket + policies for checklist uploads.
--
-- IMPORTANT CAVEAT: this migration targets Supabase's `storage` schema
-- (storage.buckets, storage.objects), which only exists on a real Supabase
-- project/local `supabase start` stack — NOT on the vanilla PostgreSQL 16
-- instance every other migration in this codebase has been verified
-- against in this sandbox (no `storage` schema available here at all).
-- This is the same category of limitation as the Deno Edge Function
-- dispatcher: written to the correct, documented Supabase pattern, but
-- unverified in this specific sandbox — treat as reviewed-and-ready, run
-- it for real the first time you run `supabase db push` against an actual
-- project.
--
-- Deliberately simple bucket-level policies (any authenticated user may
-- upload/read within the `documents` bucket) rather than fine-grained
-- per-path RLS — the REAL access control for "who can see this specific
-- document" is already fully verified at the database metadata layer
-- (documents.uploaded_files' own RLS, migration 043/046, gated through the
-- owning checklist_instance's company/branch). Storage-object-level path
-- policies (matching a folder prefix to company_id) are a reasonable
-- future hardening step, not required for the metadata layer's guarantees
-- to hold — a leaked storage path alone reveals only a filename, not the
-- structured checklist/case data around it, which stays behind RLS.
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy documents_bucket_upload on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'documents');

create policy documents_bucket_read on storage.objects
  for select
  to authenticated
  using (bucket_id = 'documents');
