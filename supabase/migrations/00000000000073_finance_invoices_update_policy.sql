-- ============================================================================
-- Migration 073: finance.invoices was missing an UPDATE policy entirely --
-- only invoices_select ever existed. Found immediately while verifying
-- migration 072's finance.record_payment(): SELECT ... FOR UPDATE under
-- RLS behaves unexpectedly with no UPDATE policy present (the row was
-- silently not found, purely due to the missing policy, not any actual
-- authorization problem), and the function's own subsequent UPDATE
-- statement would have failed identically once reached. This is a gap in
-- migration 072, not a pre-existing one -- fixed immediately, before
-- calling that migration done.
--
-- Checks EITHER finance.payment.record (record_payment's own update path)
-- OR finance.invoice.cancel (cancel_invoice's own update path) -- a user
-- with just one of the two should still be able to exercise the function
-- their permission actually grants; the function body's own explicit
-- permission check remains the real authorization gate either way, this
-- policy only needs to not be MORE restrictive than that.
-- ============================================================================

create policy invoices_update on finance.invoices
  for update
  to authenticated
  using (
    (
      core.current_role_has_permission('finance.payment.record')
      or core.current_role_has_permission('finance.invoice.cancel')
    )
    and company_id = core.current_company_id()
    and (
      core.current_cross_branch_visible()
      or branch_id = core.current_branch_id()
    )
  )
  with check (company_id = core.current_company_id());
